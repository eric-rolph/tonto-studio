import {TransportClock} from './transport-core.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// A sub-microframe tolerance avoids adding one sample after trim arithmetic.
const epsilon=1e-7;

export function trimBounds(t){
  const duration=t.wet.channels[0].length/t.wet.rate;
  const start=clamp(t.trimStart||0,0,Math.max(0,duration-1/t.wet.rate));
  const end=clamp(t.trimEnd??duration,start+1/t.wet.rate,duration);
  return {start,end,length:end-start};
}

function regionDuration(duration,settings){
  return duration&&settings.loop&&settings.loopBars?settings.loopBars*240/(settings.tempo||108):duration;
}

export function tapeDuration(takes,settings){
  const duration=Math.max(0,...takes.filter(t=>!t.muted).map(t=>
    (t.offset||0)+trimBounds(t).length/((settings.speed||1)*(t.rate||1))));
  return regionDuration(duration,settings);
}

function stemRegion(buffer,{start,end}){
  if(!buffer)return null;
  // Trim out is exclusive. Each stem may have a different sample rate.
  const {rate,channels}=buffer,left=channels[0];
  const first=Math.ceil(start*rate-epsilon);
  const last=Math.min(left.length,Math.ceil(end*rate-epsilon))-1;
  return first>last?null:{rate,left,right:channels[1]||left,first,last};
}

function addStem(out,region,time,backwards,gain){
  if(!region||!gain)return;
  const {rate,left,right,first,last}=region;
  const position=time*rate-(backwards?1:0);
  if(position>=left.length)return;
  // At slow speeds both interpolation taps must stay inside the edit.
  const index=clamp(position,first,last),i=Math.floor(index);
  const next=Math.min(i+1,last),mix=index-i;
  out[0]+=(left[i]+(left[next]-left[i])*mix)*gain;
  out[1]+=(right[i]+(right[next]-right[i])*mix)*gain;
}

export class TapePlaybackCore{
  constructor(rate=48000){
    this.rate=rate;
    this.takes=[];
    this.settings={speed:1,saturation:0,wow:0,flutter:0,loop:false};
    this.running=false;
    this.position=0;
    this.cycle=0;
    this.low=[0,0];
    this.out=new Float32Array(2);
  }
  configure(takes,settings){
    Object.assign(this.settings,settings);
    const p=this.settings;
    if(takes){
      const old=new Map(this.takes.map(t=>[t.id,t]));
      this.takes=takes.map(t=>({...old.get(t.id),...t})).filter(t=>t.wet);
    }
    // Cache all take geometry and color coefficients outside the sample loop.
    for(const t of this.takes){
      t.bounds=trimBounds(t);
      t.wetRegion=stemRegion(t.wet,t.bounds);
      t.dryRegion=stemRegion(t.dry,t.bounds);
      const offset=(t.offset||0)*this.rate,speed=(p.speed||1)*(t.rate||1);
      if(!this.running||offset!==t.offsetFrames){
        t.origin=offset;
        t.modulation=0;
      }else if(this.framePosition>offset&&t.speed!==speed){
        // Pivot speed around the current playhead so changing speed does not seek.
        t.origin=this.framePosition-(this.framePosition-t.origin)*t.speed/speed;
      }
      t.offsetFrames=offset;
      t.speed=speed;
      t.backwards=!!p.reverse!==!!t.reverse;
    }
    this.updateDuration();
    this.color=1-Math.exp(-2*Math.PI*(p.calibration?.bandwidth||18000)/(1+p.saturation*.6)/this.rate);
    this.drive=1+p.saturation*5*(p.calibration?.tapeDrive||1);
    this.bias=p.calibration?.tapeBias||0;
    this.biasOffset=Math.tanh(this.bias*this.drive);
    this.driveScale=p.saturation/Math.tanh(this.drive);
    this.wowStep=2*Math.PI*(p.calibration?.wowHz||.63)/this.rate;
    this.flutterStep=2*Math.PI*(p.calibration?.flutterHz||8.7)/this.rate;
  }
  updateDuration(){
    let end=0;
    for(const t of this.takes)if(!t.muted)end=Math.max(end,t.origin+t.bounds.length*this.rate/t.speed);
    this.duration=regionDuration(end/this.rate,this.settings);
    this.periodFrames=Math.max(1,this.duration*this.rate);
    this.renderFrames=Math.ceil(this.periodFrames-epsilon);
  }
  resetTakes(){
    for(const t of this.takes){
      t.origin=t.offsetFrames;
      t.modulation=0;
    }
    this.updateDuration();
  }
  start(frame=0,seconds=0){
    this.startFrame=frame;
    this.framePosition=seconds*this.rate;
    this.position=seconds;
    this.running=true;
    this.cycle=0;
    this.resetTakes();
    this.low.fill(0);
  }
  stop(){this.running=false;this.out.fill(0);}
  tick(frame){
    this.out.fill(0);
    if(!this.running||frame<this.startFrame)return this.out;
    const p=this.settings;
    if(!this.duration){this.stop();return this.out;}
    if(this.framePosition+epsilon>=this.periodFrames){
      if(!p.loop){this.stop();return this.out;}
      // Carry fractional frames so musical loops stay aligned with the transport.
      const cycles=Math.floor((this.framePosition+epsilon)/this.periodFrames);
      this.framePosition=Math.max(0,this.framePosition-cycles*this.periodFrames);
      this.cycle+=cycles;
      this.resetTakes();
    }
    const elapsedFrames=frame-this.startFrame,ratio=p.clockRatio||1;
    const wobble=(p.wow?p.wow*Math.sin(this.wowStep*elapsedFrames):0)
      +(p.flutter?p.flutter*Math.sin(this.flutterStep*elapsedFrames):0);
    for(const t of this.takes){
      if(this.framePosition+epsilon<t.offsetFrames)continue;
      const elapsed=Math.max(0,((this.framePosition-t.origin)*t.speed+t.modulation)/this.rate);
      // Muting a layer must never pause its playhead.
      t.modulation+=wobble*t.speed*ratio;
      if(t.muted||elapsed>=t.bounds.length)continue;
      const fade=Math.min(1,t.fadeIn?elapsed/t.fadeIn:1,t.fadeOut?(t.bounds.length-elapsed)/t.fadeOut:1);
      const time=t.backwards?t.bounds.end-elapsed:t.bounds.start+elapsed;
      addStem(this.out,t.wetRegion,time,t.backwards,t.wetGain*fade);
      addStem(this.out,t.dryRegion,time,t.backwards,t.dryGain*fade);
    }
    for(let c=0;c<2;c++){
      this.low[c]+=(this.out[c]-this.low[c])*this.color;
      const x=this.low[c];
      this.out[c]=p.saturation?x*(1-p.saturation)+this.driveScale*(Math.tanh((x+this.bias)*this.drive)-this.biasOffset):x;
    }
    this.framePosition+=ratio;
    this.position=this.framePosition/this.rate;
    return this.out;
  }
}
if(typeof AudioWorkletProcessor!=='undefined'){
 class TapePlayer extends AudioWorkletProcessor{
  constructor(){super();this.run=0;this.core=new TapePlaybackCore(sampleRate);this.clock=new TransportClock(sampleRate);this.port.onmessage=({data:m})=>{if(m.type==='configure'){this.core.configure(m.takes,m.settings);if(m.token)this.port.postMessage({ready:m.token});}if(m.type==='transport'){this.clock.command(m);if(m.action==='start')this.baseTempo=m.tempo;}if(m.type==='start'){this.run=m.run;this.linked=m.linked;this.core.start(m.frame,m.seconds);this.core.settings.clockRatio=1;}if(m.type==='stop'){this.run=m.run;this.core.stop();}};}
  process(inputs,outputs){const was=this.core.running,a=outputs[0];for(let i=0;i<a[0].length;i++){this.clock.tick(currentFrame+i);if(this.linked)this.core.settings.clockRatio=this.clock.tempo/(this.baseTempo||108);const v=this.core.tick(currentFrame+i);a[0][i]=v[0];a[1][i]=v[1];}if(currentFrame%2048===0||was&&!this.core.running)this.port.postMessage({run:this.run,running:this.core.running,position:this.core.position,cycle:this.core.cycle});return true;}
 }
 registerProcessor('studio-tape-player',TapePlayer);
}
