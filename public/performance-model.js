const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const performanceDefaults=()=>({bars:2,loop:true,countIn:4,click:true,notes:[],lanes:{}});
export const automatable=(id,controls,part)=>Object.hasOwn(controls,id)&&
 !['master','tempo','mains'].includes(id)&&(!part||id.startsWith(part+'.'));
export function validatePerformance(raw={},controls={}){
 const p=performanceDefaults();if(!raw||typeof raw!=='object')return p;
 p.bars=[1,2,4,8].includes(raw.bars)?raw.bars:2;p.loop=raw.loop!==false;p.countIn=[0,4,8].includes(raw.countIn)?raw.countIn:4;p.click=raw.click!==false;
 const beats=p.bars*4;
 for(const n of (Array.isArray(raw.notes)?raw.notes:[]).slice(0,512)){
  if(!n||![n.at,n.length,n.note,n.velocity].every(Number.isFinite)||n.at<0||n.at>=beats||n.length<=0)continue;
  p.notes.push({at:n.at,length:Math.min(beats-n.at,Math.max(1/128,n.length)),note:Math.round(clamp(n.note,0,127)),velocity:clamp(n.velocity,.01,1)});
 }
 p.notes.sort((a,b)=>a.at-b.at);
 let remaining=12000;
 for(const [id,points] of Object.entries(raw.lanes||{})){
  if(!automatable(id,controls)||!Array.isArray(points)||!remaining||Object.keys(p.lanes).length>=32)continue;
  const c=controls[id],clean=points.slice(0,Math.min(2048,remaining)).filter(p=>p&&Number.isFinite(p.at)&&p.at>=0&&p.at<=beats&&Number.isFinite(p.value)).map(p=>({at:p.at,value:clamp(p.value,c.min,c.max),...(['linear','smooth'].includes(p.curve)?{curve:p.curve}:{})})).sort((a,b)=>a.at-b.at);
  if(clean.length){p.lanes[id]=clean.filter((p,i)=>i===clean.length-1||clean[i+1].at!==p.at);remaining-=p.lanes[id].length;}
 }
 return p;
}
export function quantizeNotes(notes,grid,beats){
 if(!grid)return notes.map(n=>({...n}));
 return notes.map(n=>{const at=clamp(Math.round(n.at/grid)*grid,0,beats-grid),end=clamp(Math.round((n.at+n.length)/grid)*grid,at+grid,beats);return {...n,at,length:end-at};}).sort((a,b)=>a.at-b.at);
}

// Audio-thread transport: note boundaries and the monitor click use sample frames.
// Main-thread timers are used only to display position and collect gestures.
export class PerformanceClock{
 constructor(rate,voice,parameter){this.rate=rate;this.voice=voice;this.parameter=parameter;this.running=false;this.live=null;this.held=new Map();this.values={};}
 start(clip,{tempo=108,startFrame=0,countIn=0,recording=false}={}){
  this.stop();this.clip=clip;this.recording=recording;this.framesPerBeat=this.rate*60/tempo;this.startFrame=Math.round(startFrame);this.countIn=countIn;this.countFrames=Math.round(countIn*this.framesPerBeat);this.duration=Math.round(clip.bars*4*this.framesPerBeat);this.running=true;this.cycle=-1;this.lastBeat=null;this.clickAge=Infinity;this.position=-countIn;this.events=[];this.values={};
  if(!recording)clip.notes.forEach((n,id)=>{
   const frame=Math.min(this.duration-1,Math.round(n.at*this.framesPerBeat));
   const end=Math.max(frame+1,Math.round((n.at+n.length)*this.framesPerBeat));
   this.events.push({frame,on:true,id,n},{frame:end,on:false,id,n});
  });
  this.events.sort((a,b)=>a.frame-b.frame||Number(a.on)-Number(b.on));
  this.lanes=Object.entries(recording?{}:clip.lanes).map(([id,points])=>({id,points,index:0}));
 }
 liveOn(data){this.live=data;this.emit(data.retrigger!==false);}
 liveOff(){this.live=null;this.emit(false);}
 emit(retrigger){
  if(this.live){
   const {note,lower=note,upper=note}=this.live;
   this.voice({...this.live,lower,upper,retrigger});return;
  }
  if(!this.held.size){this.voice(null);return;}
  let last,lower=127,upper=0;
  for(const n of this.held.values()){last=n;lower=Math.min(lower,n.note);upper=Math.max(upper,n.note);}
  this.voice({...last,retrigger,lower,upper});
 }
 stop(){const had=this.held.size;this.held.clear();this.running=false;this.clickAge=Infinity;if(had)this.emit(false);}
 tick(frame){
  if(!this.running)return 0;const elapsed=frame-this.startFrame;if(elapsed<0)return 0;
  const music=elapsed-this.countFrames;
  if(music>=this.duration&&(this.recording||!this.clip.loop)){this.stop();this.position=this.clip.bars*4;return 0;}
  const cycle=music<0?-1:Math.floor(music/this.duration),local=music<0?music:music%this.duration;
  this.position=local/this.framesPerBeat;
  const newCycle=cycle!==this.cycle;
  if(newCycle){
   this.cycle=cycle;this.held.clear();this.index=0;this.values={};this.nextControlFrame=0;
   for(const lane of this.lanes)lane.index=0;
  }
  if(music>=0){
   // Continue may enter a clip halfway through. Sound only notes still held at that position.
   let changed=newCycle,retrigger=false;
   while(this.index<this.events.length&&this.events[this.index].frame<=local){
    const e=this.events[this.index++];changed=true;
    if(e.on){this.held.set(e.id,e.n);retrigger=true;}
    else this.held.delete(e.id);
   }
   if(changed&&!this.live)this.emit(retrigger);
   // Shared transport scales frames by tempo. Exact multiples of 32 can be skipped.
   if(local>=this.nextControlFrame){
    this.nextControlFrame=(Math.floor(local/32)+1)*32;
    for(const lane of this.lanes){
     const {id,points}=lane;
     while(lane.index+1<points.length&&points[lane.index+1].at<=this.position)lane.index++;
     const point=points[lane.index],next=points[lane.index+1];
     if(this.position<point.at)continue;
     let value=point.value;
     if(next&&(point.curve==='linear'||point.curve==='smooth')){
      let t=clamp((this.position-point.at)/(next.at-point.at),0,1);
      if(point.curve==='smooth')t=t*t*(3-2*t);
      value+=(next.value-value)*t;
     }
     if(this.values[id]!==value){this.values[id]=value;this.parameter(id,value);}
    }
   }
  }
  const beat=music<0?Math.floor(elapsed/this.framesPerBeat):Math.floor(local/this.framesPerBeat),tag=music<0?beat:this.countIn+cycle*this.clip.bars*4+beat;
  if(tag!==this.lastBeat){this.lastBeat=tag;this.clickAge=0;this.clickHz=beat%4===0?1400:950;}
  const age=this.clickAge++/this.rate;
  return (music<0||this.clip.click)&&age<.035?.12*Math.sin(2*Math.PI*this.clickHz*age)*Math.exp(-age*150):0;
 }
}
