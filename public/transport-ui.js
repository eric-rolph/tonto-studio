import {MidiClockInput} from './transport-core.js';
export function setupTransport({engine,tape,performanceUI,power,safe,status}){
 const root=document.createElement('section');root.id='studio-transport';root.className='studio-editor';root.innerHTML=`
  <div class="edit-head"><h2>Transport</h2>
   <div class="transport-clock"><div id="transport-pulse" aria-hidden="true"><i></i><i></i><i></i><i></i></div><output id="transport-position" aria-live="off">STOPPED</output></div>
  </div>
  <div class="editor-toolbar">
   <div class="edit-actions"><button id="transport-play">Play together</button><button id="transport-continue">Continue</button><button id="transport-stop">Stop together</button></div>
   <label>Tempo <input id="transport-tempo" type="number" min="35" max="220" value="108"> BPM</label>
   <label><input id="transport-sequence" type="checkbox" checked> Voltage sequence</label><label><input id="transport-tape" type="checkbox" checked> Tape</label>
  </div>
  <div class="editor-toolbar edit-secondary">
   <button id="clock-enable">Enable MIDI clock</button>
   <label>Clock source <select id="clock-input"><option value="">Internal</option></select></label>
   <label>Clock output <select id="clock-output"><option value="">Off</option></select></label>
  </div>
  <p id="clock-status" role="status">Play enabled parts together, or the shared phrase if no part is enabled. Tape follows tempo, changing pitch and speed. MIDI clock sends 24 pulses per beat.</p>`;
 document.querySelector('#instrument-parts').before(root);const $=s=>root.querySelector(s),input=new MidiClockInput();let running=false,beat=0,epoch=0,origin=0,tempo=engine.params.tempo,outPulse=0,lastExternal=0,externalPosition=0,starting=false,generation=0,clockPort=null;
 if(!engine.state.sequence){$('#transport-sequence').parentElement.remove();$('#clock-status').textContent='Shared audio clock: instrument clips and tape. MIDI timing uses 24 clocks per quarter note. Tape follows tempo by changing playback speed and pitch.';}
 const output=()=>engine.midiAccess?.outputs?.get($('#clock-output').value);
 function midiTime(audioTime){const stamp=engine.ctx.getOutputTimestamp?.();return stamp?.contextTime>0?stamp.performanceTime+(audioTime-stamp.contextTime)*1000:performance.now()+(audioTime-engine.ctx.currentTime)*1000;}
 function sendClock(bytes,time){try{clockPort?.send(bytes,time);}catch(e){$('#clock-status').textContent='MIDI output disconnected. '+e.message;}}
 function clearClock(){try{clockPort?.clear?.();}catch(e){$('#clock-status').textContent='Could not clear MIDI clock output. '+e.message;}}
 function sendStart(when,position){
  const time=midiTime(when);
  if(position){
   const spp=Math.min(16383,Math.floor(position*4));
   sendClock([242,spp&127,spp>>7],time);sendClock([251],time);
  }else sendClock([250],time);
 }
 function nowBeat(){return running?origin+Math.max(0,engine.ctx.currentTime-epoch)*tempo/60:beat;}
 function arm(when,position){epoch=when;origin=position;beat=position;outPulse=Math.ceil(position*24);}
 function command(m){engine.send('transport',m);tape.player?.port.postMessage({type:'transport',...m});}
 const lamps=[...root.querySelectorAll('#transport-pulse i')];
 let lastPulse=-1;
 function pulse(){
  const next=running?Math.floor(beat)%4:-1;
  if(next===lastPulse)return;
  lastPulse=next;
  lamps.forEach((lamp,i)=>lamp.classList.toggle('on',i===next));
 }
 function reflectTransport(){
  pulse();
  root.dataset.state=starting?'starting':running?'playing':'stopped';
  if(starting)$('#transport-position').textContent='STARTING';
  if(!starting&&!running&&$('#transport-position').textContent==='STARTING')$('#transport-position').textContent='STOPPED';
  $('#transport-play').setAttribute('aria-pressed',String(running));
  $('#transport-play').disabled=$('#transport-continue').disabled=running||starting;
  engine.transport.running=running;
  engine.transport.starting=starting;
  engine.transport.beat=beat;
  engine.dispatchEvent(new Event('transportstate'));
 }
 async function start(position=0,external=false){
  if(starting)return;
  const ticket=++generation,requested=performance.now();
  performanceUI.stop();
  starting=true;reflectTransport();
  try{
   await power();if(ticket!==generation)return;
   const withTape=tape.takes.some(t=>!t.muted)&&$('#transport-tape').checked;
   if(withTape)await tape.prepare();
   if(ticket!==generation)return;
   tempo=external?Math.max(35,Math.min(220,input.tempo)):engine.params.tempo;
   if(external){position+=(performance.now()-requested)*tempo/60000;engine.params.tempo=tempo;}
   const when=engine.ctx.currentTime+(external?.005:.1),frame=Math.round(when*engine.ctx.sampleRate);
   if(engine.state.sequence)engine.state.sequencer=$('#transport-sequence').checked;
   running=true;arm(when,position);
   // Arm the worklet first. A configuration message alone starts a free-running sequencer.
   command({action:'start',frame,beat:position,tempo,...(engine.state.sequence?{sequence:engine.state.sequencer}:{})});
   if(engine.state.sequence)engine.configure();
   if(withTape&&$('#transport-tape').checked)tape.startPrepared(when,position*60/tempo,true);
   clockPort=output();
   if(!external&&clockPort)sendStart(when,position);
   status('Transport running.');
  }catch(error){
   if(ticket!==generation)return;
   if(running)stop();
   throw error;
  }finally{
   if(ticket===generation){starting=false;reflectTransport();}
  }
 }
 function stop(external=false){
  generation++;beat=nowBeat();running=false;starting=false;
  if(engine.state.sequence){engine.state.sequencer=false;engine.dispatchEvent(new Event('patchchange'));}
  command({action:'stop',frame:Math.round((engine.ctx?.currentTime||0)*(engine.ctx?.sampleRate||48000))});
  tape.stop();engine.send('params',{values:engine.params});
  // Changing the selector must stop the original clock destination.
  clearClock();if(!external)sendClock([252]);clockPort=null;
  reflectTransport();
  $('#transport-position').textContent='STOPPED · BAR '+(Math.floor(beat/4)+1)+' · '+(beat%4+1).toFixed(2);
 }
 engine.transport={running:false,starting:false,beat:0,start,stop};$('#transport-tempo').value=tempo;$('#transport-play').onclick=safe(()=>start(0));$('#transport-continue').onclick=safe(()=>start(beat));$('#transport-stop').onclick=()=>stop();$('#transport-tempo').onchange=e=>{engine.set('tempo',e.target.valueAsNumber);$('#transport-tempo').value=engine.params.tempo;};
 engine.addEventListener('parameter',e=>{if(e.detail.key!=='tempo')return;const at=nowBeat();tempo=e.detail.value;$('#transport-tempo').value=tempo;if(running){
   const pending=engine.ctx.currentTime<epoch;
   arm(Math.max(engine.ctx.currentTime,epoch),at);
   command({action:'tempo',tempo,frame:Math.round(epoch*engine.ctx.sampleRate)});
   clearClock();
   if(pending&&clockPort&&!$('#clock-input').value)sendStart(epoch,at);
  }});
 engine.addEventListener('patchload',()=>{$('#transport-tempo').value=engine.params.tempo;});engine.addEventListener('panic',()=>stop());engine.addEventListener('error',()=>stop());
 function devices(){for(const [selector,ports,empty]of [['#clock-input',engine.midiAccess?.inputs,'Internal'],['#clock-output',engine.midiAccess?.outputs,'Off']]){const select=$(selector),old=select.value;select.replaceChildren(new Option(empty,''));for(const p of ports?.values()||[])if(p.state!=='disconnected')select.add(new Option(p.name||p.id,p.id));select.value=old;if(!select.value&&old){stop(true);$('#clock-status').textContent='MIDI clock device disconnected. Transport stopped.';}}}
 $('#clock-enable').onclick=safe(async()=>{await engine.midi();devices();$('#clock-status').textContent='Choose a clock source or output. MIDI clock output is opt-in.';});engine.addEventListener('midistate',devices);
 $('#clock-input').onchange=()=>{stop();input.running=false;input.last=null;input.samples=[];lastExternal=0;};$('#clock-output').onchange=()=>{if(running||starting)stop();};
 engine.addEventListener('midirealtime',e=>{if(!$('#clock-input').value||e.detail.device!==$('#clock-input').value)return;const m=input.receive(e.detail.data,e.detail.time);if(!m)return;lastExternal=performance.now();if(m.action==='position'){externalPosition=m.beat;if(!running)beat=m.beat;}if(m.action==='start'){externalPosition=m.beat;void start(externalPosition,true).catch(err=>status(err.message,true));}if(m.action==='stop')stop(true);if(m.action==='pulse'&&running&&Number.isFinite(m.tempo)){// Filter jitter; phase remains continuous within an externally clocked run.
   const measured=Math.max(35,Math.min(220,m.tempo)),at=nowBeat(),target=m.beat+Math.max(0,performance.now()-e.detail.time)*measured/60000,error=target-at;tempo=Math.max(35,Math.min(220,measured+Math.max(-measured*.04,Math.min(measured*.04,error*120))));const queued=outPulse;arm(Math.max(engine.ctx.currentTime,epoch),at);outPulse=Math.max(queued,outPulse);engine.params.tempo=tempo;$('#transport-tempo').value=Math.round(tempo*10)/10;command({action:'tempo',tempo,frame:Math.round(epoch*engine.ctx.sampleRate)});$('#clock-status').textContent='External MIDI clock · '+tempo.toFixed(1)+' BPM';}});
 setInterval(()=>{if(!running||!engine.ctx)return;beat=nowBeat();pulse();engine.transport.beat=beat;$('#transport-position').textContent=`BAR ${Math.floor(beat/4)+1} · ${(beat%4+1).toFixed(2)}`;if($('#clock-input').value&&lastExternal&&performance.now()-lastExternal>1500){stop(true);$('#clock-status').textContent='MIDI clock timed out. Transport stopped.';return;}if(clockPort){const end=beat+.12*tempo/60;while(outPulse/24<end){const time=epoch+(outPulse/24-origin)*60/tempo,delay=(time-engine.ctx.currentTime)*1000;if(delay>=-3)sendClock([248],Math.max(performance.now(),midiTime(time)));outPulse++;}}},25);
 return engine.transport;
}
