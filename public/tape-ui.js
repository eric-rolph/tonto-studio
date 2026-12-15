import {attachTakeEditor} from './tape-edit.js';
import {download} from './tape.js';
export function setupTape({engine,tape,status,safe,power}) {
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
function feedback(message,error=false){
  const notice=$('#tape-notice');
  if(notice){
    notice.textContent=message;
    notice.classList.toggle('error',error);
  }
  status(message,error);
}
const deckAction=action=>async(...args)=>{
  try{await action(...args);}
  catch(error){feedback(error.message||String(error),true);}
};
function time(t){return `${Math.floor(t/60).toString().padStart(2,'0')}:${Math.floor(t%60).toString().padStart(2,'0')}.${Math.floor(t%1*100).toString().padStart(2,'0')}`;}
$('#record').onclick=deckAction(async()=>{
  if(tape.recording){await tape.stopRecord();return;}
  const request=tape.recordRequest;
  await power();
  if(request!==tape.recordRequest)return;
  if(await tape.record())feedback(engine.micStream?'Recording synth and dry microphone. Stop to keep this take.':'Recording synth. The microphone is off.');
});
tape.addEventListener('recordend',()=>{
  const take=tape.takes.find(t=>t.id===tape.recordId);
  feedback(take?`${take.name} recorded. ${take.wet.duration.toFixed(3)} seconds. Save session to keep a file backup.`:'Recording stopped before audio arrived.');
});
$('#tape-stop').onclick=()=>{tape.stopRecord();tape.stop();feedback('Tape stopped.');};
$('#tape-play').onclick=deckAction(async()=>{
  const request=tape.playRequest;
  await power();
  if(request!==tape.playRequest)return;
  if(await tape.play()!==false)feedback(tape.recording?'Playing tape under the current recording.':'Playing tape. Press Record to layer a new take.');
});
function tapeChange(){tape.updatePlayback();}
function setSpeed(speed){
  tape.speed=speed;
  $('#tape-speed').value=Math.log2(speed);
  const pitch=12*Math.log2(speed);
  $('#speed-readout').textContent=`${speed.toFixed(2)}× · ${pitch>=0?'+':''}${pitch.toFixed(1)} st`;
  $('#tape-speed').setAttribute('aria-valuetext',speed.toFixed(2)+' times, '+pitch.toFixed(1)+' semitones');
  for(const button of $$('[data-speed]')){
    const active=Math.abs(+button.dataset.speed-speed)<.001;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',active);
  }
  tapeChange();
}
setSpeed(tape.speed);
$('#tape-speed').oninput=e=>{setSpeed(2**Number(e.target.value));};$$('[data-speed]').forEach(b=>b.onclick=()=>setSpeed(+b.dataset.speed));
for(const key of ['saturation','wow','flutter'])$('#'+key).oninput=e=>{tape[key]=+e.target.value;tapeChange();};
for(const key of ['loop','reverse'])$('#'+key).onchange=e=>{tape[key]=e.target.checked;tapeChange(key==='reverse');};
$('#import-audio').onchange=deckAction(async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  await tape.importFile(file);
  feedback(file.name+' imported. Drag the amber handles to trim the source.');
});

async function exportWav(button,take,kind){
  const label=button.textContent,report=$('#tape-export-status');
  button.disabled=true;
  button.textContent='Rendering…';
  try{
    const {blob,frames,rate,peak,bits}=await tape.render(take,kind);
    download(blob,take?`${take.name}-${kind}.wav`:'tonto-tape-mix.wav');
    const level=peak?(20*Math.log10(peak)).toFixed(2):'−∞';
    const clipped=bits!==32&&peak>1;
    let message=`${bits}-bit ${bits===32?'float':'PCM'} WAV saved. ${(frames/rate).toFixed(3)} s at ${rate/1000} kHz. Peak ${level} dBFS.`;
    if(clipped)message+=take?' This stem clipped. Export again as 32-bit float.':' This mix clipped. Lower the take gains or export as 32-bit float.';
    report.textContent=message;
    report.classList.toggle('error',clipped);
    status(message,clipped);
  }catch(error){
    report.textContent=error.message;
    report.classList.add('error');
    throw error;
  }finally{
    button.disabled=false;
    button.textContent=label;
  }
}
$('#export-mix').onclick=safe(()=>exportWav($('#export-mix')));

const cards=new Map();
tape.addEventListener('notice',e=>feedback(e.detail));
tape.addEventListener('change',renderTakes);
$('#reverse').addEventListener('change',()=>{for(const card of cards.values())card.redraw();});
let wasPlaying=false;
function renderTakes(){
  if(wasPlaying&&!tape.playing&&!tape.recording&&$('#tape-notice'))$('#tape-notice').textContent='';
  wasPlaying=tape.playing;
  $('#record').classList.toggle('active',tape.recording);
  $('#record').setAttribute('aria-pressed',String(tape.recording));
  $('#tape-play').setAttribute('aria-pressed',String(tape.playing));
  $('#record').textContent=tape.recording?'Finish':'Record';
  $('#tape-play').classList.toggle('active',tape.playing);
  $('#tape-lamp').classList.toggle('recording',tape.recording);
  $('#tape-status').textContent=tape.recording?'RECORDING':tape.playing?'PLAYING':'STOPPED';
  const root=$('#takes');
  // Preserve focus, numeric edits, expanded details and waveforms during playback.
  for(const [take,{card}] of cards)if(!tape.takes.includes(take)){
    card.remove();
    cards.delete(take);
  }
  if(!tape.takes.length){
    root.innerHTML=tape.recording?'<div class="empty-tape">Recording your first take<span>Press Finish to keep it and leave playback running, or Stop to finish both.</span></div>':
      '<div class="empty-tape">Ready for the first take<span>Press Record to capture the synth. Enable the microphone for a separate voice stem, or import mono or stereo audio.</span></div>';
    return;
  }
  root.querySelector('.empty-tape')?.remove();
  for(const [index,take] of tape.takes.entries()){
    if(!cards.has(take))cards.set(take,createTakeCard(take));
    const {card}=cards.get(take);
    if(root.children[index]!==card)root.insertBefore(card,root.children[index]||null);
  }
}

function createTakeCard(take){
  const card=document.createElement('div'),title=document.createElement('div');
  card.className='take';
  title.className='take-title';
  card.setAttribute('role','group');
  const heading=document.createElement('h3'),meta=document.createElement('small');
  meta.textContent=`${time(take.wet.duration)} · ${take.dry?'Two stems':'Imported'}`;
  title.append(heading,meta);
  const buttons=document.createElement('div');
  buttons.className='take-buttons';
  for(const [kind,label] of [['wet',take.dry?'Synth WAV':'Source WAV'],['dry','Voice WAV']]){
    if(kind==='dry'&&!take.dry)continue;
    const b=document.createElement('button');
    b.textContent=label;
    b.title='Download the original audio before trim, fades, speed and gain changes.';
    b.onclick=safe(()=>exportWav(b,take,kind));
    buttons.append(b);
  }
  title.append(buttons);
  const canvas=document.createElement('canvas');
  canvas.width=1400;
  canvas.height=144;
  canvas.className='take-wave';
  const timeline=document.createElement('div');
  timeline.className='take-timeline';
  timeline.innerHTML='<div class="trim-track"></div><div class="trim-readout"><span class="trim-from"></span><span class="trim-duration"></span><span class="trim-to"></span></div>';
  timeline.firstElementChild.append(canvas);
  const redraw=createWaveform(canvas,take,tape);
  const ctrl=document.createElement('div');
  ctrl.className='take-controls';
  const update=()=>{refreshTrim();redraw();tapeChange();};
  for(const [key,label,min,max,step] of [
    ['wetGain',take.dry?'Synth':'Source',0,1.5,.01],['dryGain','Dry voice',0,1.5,.01],
    ['rate','Speed ×',.25,4,.01],['offset','Start (s)',0,60,.001]
  ]){
    if(key==='dryGain'&&!take.dry)continue;
    const l=document.createElement('label'),input=document.createElement('input');
    l.textContent=label;
    input.dataset.label=label;
    input.type=(key==='offset'||key==='rate')?'number':'range';
    Object.assign(input,{min,max,step,value:take[key]});
    let refresh;
    if(input.type==='range'){
      const value=document.createElement('output');
      l.append(value);
      refresh=()=>{
        value.value=take[key]?(20*Math.log10(take[key])).toFixed(1)+' dB':'Off';
        input.setAttribute('aria-valuetext',value.value);
      };
      refresh();
    }
    input.oninput=()=>{
      if(!Number.isFinite(input.valueAsNumber))return;
      take[key]=Math.max(min,Math.min(max,input.valueAsNumber));
      refresh?.();
      update();
    };
    input.onchange=()=>input.value=take[key];
    l.append(input);
    ctrl.append(l);
  }
  for(const [key,label] of [['muted','Mute'],['reverse','Reverse']]){
    const button=document.createElement('button');
    button.textContent=label;
    const refresh=()=>{
      button.classList.toggle('active',!!take[key]);
      button.setAttribute('aria-pressed',String(!!take[key]));
      card.classList.toggle(key,!!take[key]);
    };
    button.onclick=()=>{take[key]=!take[key];refresh();update();};
    refresh();
    ctrl.append(button);
  }
  const del=document.createElement('button');
  del.textContent='×';
  del.className='remove-take';
  del.onclick=()=>{
    if(!confirm(`Remove ${take.name}? Export it first if you want to keep it.`))return;
    tape.stop();
    tape.takes=tape.takes.filter(t=>t!==take);
    tape.changed();
    feedback(take.name+' removed from the deck.');
    $('#record').focus({preventScroll:true});
  };
  ctrl.append(del);
  card.append(title,timeline,ctrl);
  function refreshLabels(){
    heading.textContent=take.name;
    card.setAttribute('aria-label',take.name);
    del.setAttribute('aria-label','Delete '+take.name);
    canvas.setAttribute('aria-label',take.name+' source waveform and trim boundaries');
    for(const input of card.querySelectorAll('[data-label]'))input.setAttribute('aria-label',take.name+' '+input.dataset.label);
    for(const b of buttons.children)b.setAttribute('aria-label',take.name+' '+b.textContent+' (original)');
  }
  const refreshTrim=attachTakeEditor(take,card,()=>{refreshLabels();update();});
  refreshTrim();
  refreshLabels();
  redraw();
  return {card,redraw};
}

function createWaveform(canvas,take,tape){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  // Scan each channel just once per take. A muted left channel can still have
  // a loud right channel, and the separate microphone may be the only signal.
  function peaks(buffer){
    const result=new Float32Array(w);
    for(let c=0;c<buffer.numberOfChannels;c++){
      const data=buffer.getChannelData(c);
      for(let x=0;x<w;x++){
        const start=Math.floor(x*data.length/w),end=Math.max(start+1,Math.floor((x+1)*data.length/w));
        let peak=result[x];
        for(let i=start;i<end;i++)peak=Math.max(peak,Math.abs(data[i]));
        result[x]=peak;
      }
    }
    return result;
  }
  const wet=peaks(take.wet),dry=take.dry?peaks(take.dry):null;
  return ()=>{
    const start=take.trimStart,end=take.trimEnd,duration=take.wet.duration;
    const backwards=!!tape.reverse!==!!take.reverse;
    const fadeIn=backwards?take.fadeOut:take.fadeIn,fadeOut=backwards?take.fadeIn:take.fadeOut;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#8adcca12';
    ctx.fillRect(w*start/duration,0,w*(end-start)/duration,h);
    ctx.fillStyle='#8296a550';
    for(let i=0;i<=40;i++){
      ctx.fillRect(Math.round(i*w/40),0,2,i%10===0?h:i%5===0?18:9);
    }
    ctx.fillStyle='#63787e';
    ctx.fillRect(0,Math.floor(h/2),w,1);
    for(let x=0;x<w;x++){
      const t=(x+.5)*duration/w,selected=t>=start&&t<end;
      const fade=selected?Math.min(1,fadeIn?(t-start)/fadeIn:1,fadeOut?(end-t)/fadeOut:1):1;
      const peak=Math.max(wet[x]*take.wetGain,dry?dry[x]*take.dryGain:0)*fade*h*.46;
      ctx.fillStyle=selected&&!take.muted?'#8adcca':'#526371';
      ctx.fillRect(x,h/2-peak,1,peak*2);
    }
    if(fadeIn||fadeOut){
      ctx.beginPath();
      ctx.strokeStyle='#f2b36f';
      ctx.lineWidth=2;
      for(let x=0;x<=w;x++){
        const t=start+x*(end-start)/w;
        const level=Math.min(1,fadeIn?(t-start)/fadeIn:1,fadeOut?(end-t)/fadeOut:1);
        ctx.lineTo(w*t/duration,h/2-level*(h/2-5));
      }
      ctx.stroke();
    }
  };
}

const reels=$('#reels'),rc=reels.getContext('2d');
reels.width=800;
reels.height=360;
rc.scale(2,2);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const meters=document.createElement('div');
meters.className='record-levels';
meters.innerHTML='<label>Synth <meter aria-label="Recorded synth peak" min="-60" max="0" value="-60"></meter><span></span></label>'+
  '<label>Mic <meter aria-label="Recorded microphone peak" min="-60" max="0" value="-60"></meter><span></span></label>';
$('.transport').after(meters);
const levels=[...meters.querySelectorAll('meter')];
meters.hidden=true;
tape.addEventListener('recordstart',()=>{
  for(const meter of levels){meter.value=-60;meter.nextElementSibling.textContent='−∞';}
  meters.hidden=false;
});
tape.addEventListener('recordend',()=>meters.hidden=true);
tape.addEventListener('recordchunk',e=>{
  const peaks=e.detail.channels.map(samples=>{
    let peak=0;
    for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));
    return peak;
  });
  for(const [i,level] of [Math.max(peaks[0],peaks[1]),peaks[2]].entries()){
    const db=20*Math.log10(level);
    levels[i].value=Math.min(0,Math.max(-60,db));
    levels[i].nextElementSibling.textContent=level?db.toFixed(1)+' dBFS':'−∞';
  }
});
function disc(x,y,r,fill,stroke){
  rc.beginPath();
  rc.arc(x,y,r,0,2*Math.PI);
  rc.fillStyle=fill;
  rc.fill();
  if(stroke){rc.strokeStyle=stroke;rc.stroke();}
}
function steel(x,y,r){
  const finish=rc.createLinearGradient(x-r,y-r,x+r,y+r);
  for(const [at,tone] of [[0,'#646f75'],[.26,'#e1e2dd'],[.52,'#8a949a'],[.73,'#4d575f'],[1,'#c3c9ca']]){
    finish.addColorStop(at,tone);
  }
  return finish;
}
function drawReels(angle){
  rc.clearRect(0,0,400,180);
  rc.lineWidth=2;
  rc.strokeStyle='#a87351';
  rc.beginPath();
  rc.moveTo(45,104);
  rc.lineTo(126,164);
  rc.lineTo(274,164);
  rc.lineTo(355,104);
  rc.stroke();
  for(const x of [125,275]){
    disc(x,156,9,steel(x,156,9),'#101417');
    disc(x,156,4,'#23292c');
  }
  for(const x of [165,200,235]){
    rc.fillStyle='#5c686e';
    rc.beginPath();rc.roundRect(x-11,150,22,13,4);rc.fill();
    rc.fillStyle='#c3c9c6';rc.fillRect(x-9,159,18,3);
  }
  for(const x of [105,295]){
    rc.save();
    rc.translate(x,79);
    const rim=steel(0,0,73);
    disc(0,2,75,'#080b0d','#101315');
    disc(0,0,73,rim,'#bac1c4');
    disc(0,0,68,'#394048');
    disc(0,0,66,rim);
    rc.rotate(angle+(x===105?0:Math.PI/3));
    for(let i=0;i<3;i++){
      rc.rotate(2*Math.PI/3);
      rc.beginPath();
      rc.arc(0,0,58,-.64,.64);
      rc.arc(0,0,33,.46,-.46,true);
      rc.closePath();rc.fillStyle='#19191b';rc.fill();
      rc.strokeStyle='#45484b';rc.stroke();
      rc.lineWidth=1;
      for(let r=34;r<(x===105?56:46);r+=2){
        rc.beginPath();rc.arc(0,0,r,-.46,.46);rc.strokeStyle='#704934';rc.stroke();
      }
      disc(-27,46,3,'#20262c','#7d888b');
    }
    disc(0,0,27,'#1e2329','#60676a');
    disc(0,0,23,'#343d45','#0d1113');
    for(let i=0;i<3;i++){
      rc.rotate(2*Math.PI/3);
      disc(16,0,3,'#0e1419','#6c7778');
    }
    disc(0,0,10,'#e6aa68','#121519');
    disc(0,0,6,steel(0,0,6));
    rc.restore();
  }
}
let last=0,angle=0,animation=null,duration=0;
const counter=$('#tape-time');
counter.setAttribute('aria-live','off');
function animate(now){
  animation=requestAnimationFrame(animate);
  if(now-last<50)return;
  const elapsed=tape.recording?engine.ctx.currentTime-tape.recordStart:tape.position||0;
  counter.textContent=time(elapsed);
  const limit=tape.recording?180:duration;
  counter.parentElement.style.setProperty('--progress',(limit?Math.min(100,100*elapsed/limit):0)+'%');
  if(!reduced.matches){
    if(last)angle+=(now-last)*.0015*tape.speed*(tape.reverse?-1:1);
    drawReels(angle);
  }
  last=now;
}
tape.addEventListener('edit',()=>{if(tape.playing)duration=tape.duration();});
tape.addEventListener('change',()=>{
  if(tape.playing||tape.recording){
    duration=tape.duration();
    if(animation===null)animation=requestAnimationFrame(animate);
  }else{
    cancelAnimationFrame(animation);
    animation=null;
    last=0;
    counter.textContent=time(0);
    counter.parentElement.style.removeProperty('--progress');
  }
});
drawReels(0);
renderTakes();
}
