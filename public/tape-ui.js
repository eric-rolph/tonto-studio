import {attachTakeEditor} from './tape-edit.js';
import {download} from './tape.js';
export function setupTape({engine,tape,status,safe,power}) {
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
function time(t){return `${Math.floor(t/60).toString().padStart(2,'0')}:${Math.floor(t%60).toString().padStart(2,'0')}.${Math.floor(t%1*100).toString().padStart(2,'0')}`;}
$('#record').onclick=safe(async()=>{
  if(tape.recording){await tape.stopRecord();return;}
  const request=tape.recordRequest;
  await power();
  if(request!==tape.recordRequest)return;
  if(await tape.record())status(engine.micStream?'Recording synth and dry microphone. Stop to keep this take.':'Recording synth. The microphone is off.');
});
tape.addEventListener('recordend',()=>{
  const take=tape.takes.find(t=>t.id===tape.recordId);
  status(take?`${take.name} recorded. ${take.wet.duration.toFixed(3)} seconds. Save session to keep a file backup.`:'Recording stopped before audio arrived.');
});
$('#tape-stop').onclick=()=>{tape.stopRecord();tape.stop();};$('#tape-play').onclick=safe(async()=>{const request=tape.playRequest;await power();if(request!==tape.playRequest)return;if(await tape.play()!==false)status('Tape playback started. Play or record another pass over it.');});
function tapeChange(){tape.updatePlayback();}
function setSpeed(speed){tape.speed=speed;$('#tape-speed').value=Math.log2(speed);$('#speed-readout').textContent=`${speed.toFixed(2)}× · ${(12*Math.log2(speed)>=0?'+':'')+(12*Math.log2(speed)).toFixed(1)} st`;$$('[data-speed]').forEach(b=>b.classList.toggle('active',Math.abs(+b.dataset.speed-speed)<.001));tapeChange();}
$('#tape-speed').oninput=e=>{setSpeed(2**Number(e.target.value));};$$('[data-speed]').forEach(b=>b.onclick=()=>setSpeed(+b.dataset.speed));
for(const key of ['saturation','wow','flutter'])$('#'+key).oninput=e=>{tape[key]=+e.target.value;tapeChange();};
for(const key of ['loop','reverse'])$('#'+key).onchange=e=>{tape[key]=e.target.checked;tapeChange(key==='reverse');};
$('#import-audio').onchange=safe(async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  await tape.importFile(file);
  status('Audio imported into the tape deck.');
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
tape.addEventListener('notice',e=>status(e.detail));
tape.addEventListener('change',renderTakes);
$('#reverse').addEventListener('change',()=>{for(const card of cards.values())card.redraw();});
function renderTakes(){
  $('#record').classList.toggle('active',tape.recording);
  $('#record').setAttribute('aria-pressed',String(tape.recording));
  $('#tape-play').setAttribute('aria-pressed',String(tape.playing));
  $('#record').textContent=tape.recording?'● Recording':'● Record';
  $('#tape-play').classList.toggle('active',tape.playing);
  $('#tape-lamp').classList.toggle('recording',tape.recording);
  $('#tape-status').textContent=tape.recording?'RECORDING':tape.playing?'PLAYING':'STOPPED';
  $('#take-count').textContent=`${tape.takes.length} TAKE${tape.takes.length===1?'':'S'}`;
  const root=$('#takes');
  // Preserve focus, numeric edits, expanded details and waveforms during playback.
  for(const [take,{card}] of cards)if(!tape.takes.includes(take)){
    card.remove();
    cards.delete(take);
  }
  if(!tape.takes.length){
    root.innerHTML='<div class="empty-tape">No recordings yet.<span>Press Record to capture the synth and microphone, or import an audio file.</span></div>';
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
  const heading=document.createElement('h3'),meta=document.createElement('small');
  meta.textContent=`${time(take.wet.duration)} / ${take.dry?'2 STEMS':'IMPORTED'}`;
  title.append(heading,meta);
  const buttons=document.createElement('div');
  buttons.className='take-buttons';
  for(const [kind,label] of [['wet',take.dry?'Synth WAV':'Source WAV'],['dry','Voice WAV']]){
    if(kind==='dry'&&!take.dry)continue;
    const b=document.createElement('button');
    b.textContent=label;
    b.onclick=safe(()=>exportWav(b,take,kind));
    buttons.append(b);
  }
  title.append(buttons);
  const canvas=document.createElement('canvas');
  canvas.width=550;
  canvas.height=55;
  canvas.className='take-wave';
  const redraw=createWaveform(canvas,take,tape);
  const ctrl=document.createElement('div');
  ctrl.className='take-controls';
  const update=()=>{redraw();tapeChange();};
  for(const [key,label,min,max,step] of [
    ['wetGain',take.dry?'SYNTH':'SOURCE',0,1.5,.01],['dryGain','DRY VOICE',0,1.5,.01],
    ['rate','SPEED ×',.25,4,.01],['offset','START s',0,60,.001]
  ]){
    if(key==='dryGain'&&!take.dry)continue;
    const l=document.createElement('label'),input=document.createElement('input');
    l.textContent=label;
    input.dataset.label=label;
    input.type=(key==='offset'||key==='rate')?'number':'range';
    Object.assign(input,{min,max,step,value:take[key]});
    input.oninput=()=>{
      if(!Number.isFinite(input.valueAsNumber))return;
      take[key]=Math.max(min,Math.min(max,input.valueAsNumber));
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
    };
    button.onclick=()=>{take[key]=!take[key];refresh();update();};
    refresh();
    ctrl.append(button);
  }
  const del=document.createElement('button');
  del.textContent='×';
  del.onclick=()=>{
    if(!confirm(`Remove ${take.name}? Export it first if you want to keep it.`))return;
    tape.stop();
    tape.takes=tape.takes.filter(t=>t!==take);
    tape.changed();
  };
  ctrl.append(del);
  card.append(title,canvas,ctrl);
  function refreshLabels(){
    heading.textContent=take.name;
    del.setAttribute('aria-label','Delete '+take.name);
    canvas.setAttribute('aria-label',take.name+' source waveform and trim boundaries');
    for(const input of card.querySelectorAll('[data-label]'))input.setAttribute('aria-label',take.name+' '+input.dataset.label);
  }
  attachTakeEditor(take,card,()=>{refreshLabels();update();});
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
    ctx.fillStyle='#91a397';
    ctx.fillRect(0,Math.floor(h/2),w,1);
    for(let x=0;x<w;x++){
      const t=(x+.5)*duration/w,selected=t>=start&&t<end;
      const fade=selected?Math.min(1,fadeIn?(t-start)/fadeIn:1,fadeOut?(end-t)/fadeOut:1):1;
      const peak=Math.max(wet[x]*take.wetGain,dry?dry[x]*take.dryGain:0)*fade*h*.46;
      ctx.fillStyle=selected&&!take.muted?'#adbf88':'#55665a';
      ctx.fillRect(x,h/2-peak,1,peak*2);
    }
    ctx.fillStyle='#e7b477';
    for(const boundary of [start,end])ctx.fillRect(Math.round((w-2)*boundary/duration),0,2,h);
  };
}

const rc=$('#reels').getContext('2d');let last=0;
function animate(now){requestAnimationFrame(animate);if(now-last<50)return;last=now;const elapsed=tape.recording?engine.ctx.currentTime-tape.recordStart:tape.playing?(tape.position??Math.max(0,engine.ctx.currentTime-tape.playStart)):0;$('#tape-time').textContent=time(elapsed);rc.clearRect(0,0,300,112);const angle=(tape.playing||tape.recording)?now*.0015*tape.speed*(tape.reverse?-1:1):0;for(const x of [79,221]){rc.save();rc.translate(x,56);rc.rotate(angle);rc.strokeStyle='#81958c';rc.fillStyle='#151b19';rc.lineWidth=2;rc.beginPath();rc.arc(0,0,45,0,Math.PI*2);rc.fill();rc.stroke();for(let i=0;i<3;i++){rc.rotate(Math.PI*2/3);rc.fillStyle='#929b90';rc.beginPath();rc.roundRect(-8,-36,16,27,6);rc.fill();}rc.fillStyle='#e7b477';rc.beginPath();rc.arc(0,0,5,0,Math.PI*2);rc.fill();rc.restore();}rc.strokeStyle='#b59973';rc.beginPath();rc.moveTo(79,102);rc.lineTo(221,102);rc.stroke();}
requestAnimationFrame(animate);renderTakes();
}
