import {validatePerformance,quantizeNotes,automatable} from './performance-model.js';
import {controlName,setupMidiLearn} from './midi-learn.js';
export function setupPerformance({engine,root,power,safe,status,syncControls,format,controls,families={},midiStorageKey,midiDefaultTarget}){
 root.innerHTML=`<div class="performance-heading"><h2>Notes &amp; motion</h2><output id="performance-position" aria-live="off">STOPPED</output></div>
 <div class="performance-transport"><div class="edit-actions"><button id="performance-record" aria-pressed="false">Record loop</button><button id="performance-play" aria-pressed="false">Play loop</button><button id="performance-stop" disabled>Stop</button></div><label>Length <select id="performance-bars">${[1,2,4,8].map(n=>`<option value="${n}">${n} ${n===1?'bar':'bars'}</option>`).join('')}</select></label><label>Tempo <input type="number" id="performance-tempo" min="35" max="220"> BPM</label><span>4/4</span></div>
 <div class="performance-options"><label><input type="checkbox" id="performance-loop"> Repeat</label><label><input type="checkbox" id="performance-click"> Metronome</label><label>Count-in <select id="performance-count"><option value="0">None</option><option value="4">1 bar</option><option value="8">2 bars</option></select></label><label><input type="checkbox" id="performance-overdub"> Overdub</label><label><input type="checkbox" id="capture-notes" checked> Record notes</label><label><input type="checkbox" id="capture-motion" checked> Record controls</label></div>
 <p class="performance-help">Recording replaces only the selected tracks. Use Overdub to layer a pass. The metronome stays off tape.</p>
 <div class="performance-preview"><canvas id="performance-roll" width="1000" height="132" aria-label="Recorded notes arranged by pitch and beat"></canvas><div id="performance-playhead" hidden></div></div>
 <div class="loop-result"><p id="performance-summary" role="status"></p><a href="#clip-editor">Open piano roll</a></div>
 <details class="performance-editor"><summary>Edit notes &amp; automation</summary><div class="inline"><button id="performance-add">Add note</button><label>Grid <select id="performance-grid"><option value=".25">1/16</option><option value=".5">1/8</option><option value="1">1/4</option></select></label><button id="performance-quantize">Quantize notes</button><button id="performance-clear">Clear loop</button></div><p class="performance-help">Beat positions start at 0. MIDI note 60 is C4. Master volume, tempo and mains stay outside automation.</p><div class="note-table-scroll"><table class="note-table"><thead><tr><th>Pitch (MIDI)</th><th>Start beat</th><th>Length</th><th>Velocity</th><th></th></tr></thead><tbody id="performance-notes"></tbody></table></div><div id="performance-lanes"></div></details>
 <details id="midi-learn-panel"></details>`;
 const $=s=>root.querySelector(s),active=new Map();let mode=null,start=0,tempo=108,buffer=null,captured=false,limit=false,restore={},started=false,heldBefore=new Map(),generation=0;
 const clip=()=>engine.state.performance,beats=()=>clip().bars*4;
 const targetPart=()=>engine.state.parts?.[engine.activePart]?.enabled?engine.activePart:null;
 function beat(){return (engine.ctx.currentTime-start)*tempo/60;}
 function changed(){engine.state.performance=validatePerformance(clip(),controls);engine.configure();render();engine.history?.flush();}
 function draw(){
  const c=mode==='record'&&started?buffer:clip(),canvas=$('#performance-roll'),ctx=canvas.getContext('2d');
  const ratio=Math.min(devicePixelRatio||1,2),w=Math.max(1,canvas.clientWidth),h=132;
  const notes=c===buffer?[...c.notes,...active.values()]:c.notes;
  const lo=Math.min(48,...notes.map(n=>n.note)),hi=Math.max(72,...notes.map(n=>n.note)),row=(h-28)/(hi-lo+1);
  if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio);
  if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.fillStyle='#151a1e';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#20282e';ctx.fillRect(0,0,w,21);
  ctx.font='11px monospace';
  for(let b=0;b<c.bars*4;b++){
   const x=b/(c.bars*4)*w;
   ctx.fillStyle=b%4===0?'#56636c':'#303b40';ctx.fillRect(Math.floor(x),0,1,h);
   if(b%4===0){ctx.fillStyle='#c3d1d8';ctx.fillText(String(b/4+1),x+5,14);}
  }
  if(!notes.length){
   ctx.fillStyle='#afc0c9';ctx.font='13px system-ui';ctx.textAlign='center';
   ctx.fillText(mode==='record'?'Play a key to capture notes':Object.keys(c.lanes).length?'Automation only':'Record a phrase or open the piano roll',w/2,80,w-20);
   ctx.textAlign='left';
  }
  for(const n of notes){
   ctx.fillStyle=n.length?`rgba(242,179,111,${.4+n.velocity*.6})`:'#ff918c';
   const length=n.length??Math.max(0,beat()-n.at);
   ctx.fillRect(n.at/(c.bars*4)*w,24+(hi-n.note)*row,Math.max(2,length/(c.bars*4)*w-1),Math.max(2,row-1));
  }
 }
 function render(){root.dataset.mode=mode||'stopped';const c=clip(),locked=!!(mode||engine.transport?.running||engine.transport?.starting);$('#performance-bars').value=c.bars;$('#performance-tempo').value=engine.params.tempo;$('#performance-count').value=c.countIn;$('#performance-loop').checked=c.loop;$('#performance-click').checked=c.click;
  for(const id of ['performance-bars','performance-tempo','performance-count','performance-loop','capture-notes','capture-motion','performance-overdub','performance-add','performance-quantize','performance-clear'])$('#'+id).disabled=id==='performance-tempo'?!!mode:locked;
  $('#performance-click').disabled=locked&&!mode;
  for(const el of document.querySelectorAll('#tempo,#transport-tempo'))el.disabled=!!mode;
  $('#performance-record').disabled=!!mode;$('#performance-play').disabled=!!mode||!(c.notes.length||Object.keys(c.lanes).length);$('#performance-stop').disabled=!mode;
  $('#performance-record').setAttribute('aria-pressed',String(mode==='record'));$('#performance-play').setAttribute('aria-pressed',String(mode==='play'));
  $('#performance-summary').textContent=`${c.notes.length} ${c.notes.length===1?'note':'notes'} · ${Object.keys(c.lanes).length} automation ${Object.keys(c.lanes).length===1?'lane':'lanes'} · ${c.bars} ${c.bars===1?'bar':'bars'}`;
  const rows=$('#performance-notes');rows.replaceChildren();c.notes.forEach((n,i)=>{const tr=document.createElement('tr');for(const [key,min,max,step] of [['note',0,127,1],['at',0,beats()-.01,.01],['length',.01,beats(),.01],['velocity',.01,1,.01]]){const td=document.createElement('td'),input=document.createElement('input');input.type='number';Object.assign(input,{min,max,step,value:Math.round(n[key]*1000)/1000,disabled:locked});input.setAttribute('aria-label',`Note ${i+1} ${key}`);input.onchange=()=>{if(input.value===''){input.value=n[key];return;}n[key]=Math.max(min,Math.min(max,+input.value));changed();};td.append(input);tr.append(td);}const td=document.createElement('td'),button=document.createElement('button');button.textContent='Remove';button.disabled=locked;button.setAttribute('aria-label',`Remove note ${i+1}`);button.onclick=()=>{c.notes.splice(i,1);changed();};td.append(button);tr.append(td);rows.append(tr);});
  const lanes=$('#performance-lanes');lanes.replaceChildren();for(const [key,points]of Object.entries(c.lanes)){const row=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button');row.className='mapping-row';label.textContent=controlName(key,controls,families)+` · ${points.length} points`;button.textContent='Remove lane';button.disabled=locked;button.onclick=()=>{delete c.lanes[key];changed();};row.append(label,button);lanes.append(row);}draw();
 }
 function closeNote(id,at){const n=active.get(id);if(!n)return;active.delete(id);// A fast tap can begin and end in one audio quantum. Keep it at minimum clip resolution.
  n.length=Math.min(beats()-n.at,Math.max(1/128,at-n.at));if(n.length>0&&buffer.notes.length<512)buffer.notes.push(n);else if(buffer.notes.length>=512)limit=true;}
 function beginHeld(){if(started||mode!=='record'||beat()<0)return;started=true;if($('#capture-notes').checked)for(const [id,n]of heldBefore)active.set(id,{...n,at:0});}
 function finish(){
  if(!mode)return;
  generation++;
  if(mode==='starting'){
   mode=null;$('#performance-position').textContent='STOPPED';render();
   return;
  }
  beginHeld();
  const was=mode,at=beat();mode=null;engine.performanceTempo=null;
  if(was==='record'&&at>=0){
   for(const id of active.keys())closeNote(id,at);
   engine.state.performance=validatePerformance(buffer,controls);
   engine.configure();engine.history?.flush();captured=true;
  }
  engine.send('performance',{action:'stop',restore:Object.fromEntries(Object.keys(restore).map(key=>[key,engine.params[key]]))});
  active.clear();restore={};buffer=null;syncControls();
  for(const key of document.querySelectorAll('.key.loop-note'))key.classList.remove('loop-note');
  $('#performance-position').textContent='STOPPED';$('#performance-playhead').hidden=true;render();
  status(was==='record'&&at>=0?(limit?'Capture limit reached. The recorded portion was kept.':'Performance recorded.'):'Performance stopped.');
 }
 async function begin(recording){
  if(mode)return;
  const notes=$('#capture-notes').checked,motion=$('#capture-motion').checked,overdub=$('#performance-overdub').checked;
  if(recording&&!notes&&!motion)throw new Error('Choose notes, controls, or both to record.');
  engine.transport?.stop();
  const ticket=++generation;
  mode='starting';$('#performance-position').textContent='STARTING';render();
  try{await power();}
  catch(error){if(ticket!==generation)return;finish();throw error;}
  if(ticket!==generation)return;
  engine.history?.flush();
  tempo=engine.params.tempo;engine.performanceTempo=tempo;mode=recording?'record':'play';
  started=false;limit=false;active.clear();
  const part=targetPart();
  heldBefore=new Map([...engine.notes].filter(([,note])=>(note.part||null)===part));
  const playback=structuredClone(clip());
  // A single pass auditions the unarmed material without erasing it.
  if(recording){
   playback.loop=false;
   if(!overdub){
    if(notes)playback.notes=[];
    if(motion)playback.lanes={};
   }
   buffer=structuredClone(playback);buffer.loop=clip().loop;
  }
  const count=recording?clip().countIn:0,transportStart=engine.ctx.currentTime+.08;
  start=transportStart+count*60/tempo;
  restore=playback.lanes;
  engine.send('performance',{action:'start',part,clip:playback,options:{
   tempo,startFrame:Math.round(transportStart*engine.ctx.sampleRate),countIn:count,
   recording:recording&&!overdub&&notes&&motion
  }});
  render();
  status(recording?(overdub?'Overdubbing after the count-in.':'Record the selected notes or controls after the count-in.'):'Performance playing. Use Tape Record to capture the resulting audio.');
 }
 $('#performance-record').onclick=safe(()=>begin(true));$('#performance-play').onclick=safe(()=>begin(false));$('#performance-stop').onclick=finish;
 for(const [id,key]of [['performance-bars','bars'],['performance-count','countIn'],['performance-loop','loop'],['performance-click','click']])$('#'+id).onchange=e=>{clip()[key]=e.target.type==='checkbox'?e.target.checked:+e.target.value;if(key==='click'&&mode){if(buffer)buffer.click=clip().click;engine.send('performance',{action:'click',enabled:clip().click});engine.dispatchEvent(new Event('patchchange'));}else changed();};
 $('#performance-tempo').onchange=e=>{engine.set('tempo',e.target.valueAsNumber);syncControls();render();};engine.addEventListener('parameter',e=>{
  const {key,value,previous}=e.detail;if(key==='tempo')$('#performance-tempo').value=value;
  const family=Object.keys(engine.state.parts||{}).length>1?engine.activePart:null;
  if(mode!=='record'||!$('#capture-motion').checked||!automatable(key,controls,family))return;const at=beat();if(at<0||at>=beats())return;
  let lane=buffer.lanes[key];if(!lane){if(Object.keys(buffer.lanes).length>=32){limit=true;return;}lane=buffer.lanes[key]=[{at:0,value:previous}];}
  const size=Object.values(buffer.lanes).reduce((n,l)=>n+l.length,0);if(lane.length>=2048||size>=12000){limit=true;return;}
  const last=lane.at(-1),interval=tempo/60*.02;if(lane.length>1&&Math.floor(at/interval)===Math.floor(last.at/interval)){last.at=at;last.value=value;}else lane.push({at,value});
 });
 engine.addEventListener('noteaction',e=>{if(mode!=='record'||!$('#capture-notes').checked)return;const at=beat(),n=e.detail;if(n.on&&(n.part||null)!==targetPart())return;if(at<0){if(n.on)heldBefore.set(n.id,{note:n.note,velocity:n.velocity});else heldBefore.delete(n.id);return;}if(at>=beats())return;beginHeld();closeNote(n.id,at);if(n.on)active.set(n.id,{at,note:n.note,velocity:n.velocity});});
 engine.addEventListener('meter',e=>{if(!mode||mode==='starting')return;beginHeld();const p=e.detail.performance;if(!p)return;const at=beat();if(at>=beats()&&(mode==='record'||!clip().loop))return finish();const position=at<0?at:p.position;for(const key of document.querySelectorAll('.key'))key.classList.toggle('loop-note',mode==='play'&&(p.notes||[]).includes(+key.dataset.note));$('#performance-position').textContent=at<0?`COUNT IN · ${Math.ceil(-at)}`:`${mode==='record'?'REC':'PLAY'} · BAR ${Math.floor(position/4)+1} · ${Math.floor(position%4)+1}`;
  if(mode==='record'&&at>=0)draw();
  $('#performance-playhead').hidden=at<0;$('#performance-playhead').style.left=Math.max(0,Math.min(100,position/beats()*100))+'%';
  if(mode==='play')for(const [key,value]of Object.entries(p.values||{})){const c=controls[key],output=document.querySelector(`[data-value="${key}"]`);if(output)output.textContent=format(value,c);for(const el of document.querySelectorAll(`[data-param="${key}"]${key==='expression'?',#expression':''}`)){if(el.type==='checkbox')el.checked=value>.5;else el.value=c.log?Math.log(value/c.min)/Math.log(c.max/c.min):value;}const dial=document.querySelector(`[data-dial="${key}"]`);if(dial)dial.style.setProperty('--turn',(-135+270*(c.log?Math.log(value/c.min)/Math.log(c.max/c.min):(value-c.min)/(c.max-c.min)))+'deg');}
 });
 let transportBusy=false;
 engine.addEventListener('transportstate',()=>{
  const busy=engine.transport.running||engine.transport.starting;
  if(busy!==transportBusy){transportBusy=busy;render();}
 });
 engine.addEventListener('panic',finish);engine.addEventListener('patchload',render);engine.addEventListener('error',finish);
 $('#performance-add').onclick=()=>{if(clip().notes.length>=512)return status('The loop holds up to 512 notes.',true);clip().notes.push({note:60,at:0,length:1,velocity:.8});changed();};
 $('#performance-quantize').onclick=()=>{clip().notes=quantizeNotes(clip().notes,+$('#performance-grid').value,beats());changed();status('Note starts and ends aligned to the selected grid.');};
 $('#performance-clear').onclick=()=>{clip().notes=[];clip().lanes={};changed();status('Loop cleared. Undo restores it.');};
 window.addEventListener('beforeunload',e=>{if(captured||mode==='record'){e.preventDefault();e.returnValue='';}});
 engine.snapshotPerformance=()=>{if(mode!=='record'||!buffer||beat()<0)return structuredClone(clip());beginHeld();const copy=structuredClone(buffer),at=Math.min(beats(),Math.max(0,beat()));for(const n of active.values())if(at>n.at)copy.notes.push({...n,length:at-n.at});return validatePerformance(copy,controls);};
 engine.stopPerformance=finish;document.addEventListener('click',e=>{if(e.target.closest('#save-patch,#export-patch,#save-session'))finish();},true);
 new ResizeObserver(draw).observe($('#performance-roll'));
 setupMidiLearn({engine,root:$('#midi-learn-panel'),status,safe,controls,families,storageKey:midiStorageKey,defaultTarget:midiDefaultTarget});render();return {stop:finish,render,get mode(){return mode;}};
}
