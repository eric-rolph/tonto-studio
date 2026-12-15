import {spectrumDisplay} from './spectrum.js';
const peakOf=data=>{
 let peak=0;
 for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]));
 return peak;
};
const decibels=peak=>peak>1e-5?(20*Math.log10(peak)).toFixed(1):'−∞';
const display=(element,text)=>{if(element.textContent!==text)element.textContent=text;};
// All traces share the same time window. Display gain never affects the meters.
export function setupLiveSignal(engine,root){
 const canvas=root.querySelector('canvas'),context=canvas.getContext('2d');
 const output=Array.from({length:4},()=>new Float32Array(2048)),microphone=new Float32Array(2048);
 const windowControl=root.querySelector('#scope-window'),gainControl=root.querySelector('#scope-gain');
 const state=root.querySelector('#scope-state');
 const outMeter=root.querySelector('#out-meter'),outLevel=root.querySelector('#scope-output-level');
 const micMeter=root.querySelector('#scope-mic-meter'),micLevel=root.querySelector('#scope-mic-level');
 const channels=document.createElement('div');channels.className='signal-channels';
 channels.style.marginLeft='auto';channels.style.fontVariantNumeric='tabular-nums';
 const legend=root.querySelector('.signal-legend');legend.style.flexWrap='wrap';legend.append(channels);
 const dock=root.querySelector('#dock-signal');
 dock.onclick=()=>{const on=root.classList.toggle('docked');dock.textContent=on?'Undock':'Dock';dock.setAttribute('aria-pressed',String(on));};
 let width=0,height=0,idle=false,frequency=false;
 const spectrum=root.querySelector('#spectrum'), drawSpectrum=spectrumDisplay(context);
 const label=canvas.getAttribute('aria-label');
 spectrum.onclick=()=>{
  frequency=!frequency;
  idle=false;
  spectrum.setAttribute('aria-pressed',String(frequency));
  for(const input of [windowControl,gainControl])input.closest('label').hidden=frequency;
  canvas.setAttribute('aria-label',frequency?'Output and mic spectrum in decibels by frequency in Hz':label);
 };
 for(const input of [windowControl,gainControl])input.addEventListener('change',()=>{idle=false;});
 return function drawLiveSignal(){
  const rect=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,2);
  const nextWidth=Math.round(rect.width*ratio),nextHeight=Math.round(rect.height*ratio);
  const running=engine.ctx?.state==='running'&&engine.monitorAnalysers;
  const rate=engine.ctx?.sampleRate||48000,count=Math.max(2,Math.min(microphone.length,Math.round(Number(windowControl.value)*rate/1000))),gain=Number(gainControl.value);
  display(state,running&&frequency?'LIVE · Hz':running?`LIVE · ${(count/rate*1000).toFixed(1)} ms`:engine.ctx?'AUDIO SUSPENDED':'AUDIO OFF');
  if(!running&&idle&&width===nextWidth&&height===nextHeight)return;
  idle=!running;
  const active=engine.quadEnabled?4:2;
  for(let i=0;i<active;i++){
   if(running)engine.monitorAnalysers[i].getFloatTimeDomainData(output[i]);
   else output[i].fill(0);
  }
  if(running)engine.micAnalyser.getFloatTimeDomainData(microphone);
  else microphone.fill(0);
  const left=peakOf(output[0]),right=peakOf(output[1]),micPeak=peakOf(microphone);
  const rearL=engine.quadEnabled?peakOf(output[2]):0,rearR=engine.quadEnabled?peakOf(output[3]):0;
  const peak=Math.max(left,right,rearL,rearR);
  outMeter.value=Math.min(1,peak);display(outLevel,decibels(peak)+' dBFS');
  micMeter.value=Math.min(1,micPeak);display(micLevel,decibels(micPeak)+' dBFS');
  display(channels,engine.quadEnabled
   ?`FL ${decibels(left)}  FR ${decibels(right)}  RL ${decibels(rearL)}  RR ${decibels(rearR)} dBFS`
   :`L ${decibels(left)}  R ${decibels(right)} dBFS`);
  if(!nextWidth||!nextHeight)return;
  if(width!==nextWidth||height!==nextHeight){canvas.width=width=nextWidth;canvas.height=height=nextHeight;}
  context.clearRect(0,0,width,height);
  if(frequency)return drawSpectrum({engine,width,height,ratio,running,active,rate});
  context.lineWidth=ratio;context.strokeStyle='#8fb7bb30';context.beginPath();
  for(let x=0;x<=width;x+=width/10){context.moveTo(x,0);context.lineTo(x,height);}
  for(let y=0;y<=height;y+=height/6){context.moveTo(0,y);context.lineTo(width,y);}
  context.stroke();
  context.strokeStyle='#8fb7bb70';context.beginPath();
  for(let x=0;x<width;x+=width/50){context.moveTo(x,height/2-3*ratio);context.lineTo(x,height/2+3*ratio);}
  context.stroke();
  context.font=`${10*ratio}px monospace`;
  context.fillStyle='#97afb5';
  context.fillText('+'+(1/gain),6*ratio,13*ratio);
  context.fillText('−'+(1/gain),6*ratio,height-6*ratio);
  if(!running){
   context.textAlign='center';
   context.fillText('PLAY A KEY TO START AUDIO',width/2,height/2-13*ratio);
   context.textAlign='left';
  }
  // Draw every sample, including short transients between adjacent pixels.
  for(let channel=0;channel<=active;channel++){
   const mic=channel===active,data=mic?microphone:output[channel];
   context.strokeStyle=mic?'#87bfb2':'#e7b477';context.lineWidth=1.5*ratio;context.beginPath();
   for(let i=0;i<count;i++){
    const x=i*(width-1)/(count-1);
    const amplitude=Math.max(-1.12,Math.min(1.12,data[data.length-count+i]*gain)),y=height/2-amplitude*height*.42;
    if(i===0)context.moveTo(x,y);else context.lineTo(x,y);
   }
   context.stroke();
  }
 };
}
