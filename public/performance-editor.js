import {automatable,validatePerformance} from './performance-model.js';
import {parseMidi,writeMidi} from './midi-file.js';
import {download} from './tape.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const pitch=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1);
const rows=24;
const round=n=>Math.round(n*1000)/1000;

function canvas(el){
 const {width:w,height:h}=el.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,2);
 el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);
 const c=el.getContext('2d');
 c.setTransform(ratio,0,0,ratio,0,0);
 c.fillStyle='#151a1e';c.fillRect(0,0,w,h);
 return {c,w,h};
}

function point(el,event){
 const {left,top,width:w,height:h}=el.getBoundingClientRect();
 return {x:event.clientX-left,y:event.clientY-top,w,h};
}

export function setupPerformanceEditor({engine,performanceUI,status,controls}){
 const root=document.createElement('section');
 root.className='studio-panel';root.id='clip-editor';
 root.innerHTML=`
  <h2>Clip editor</h2>
  <div class="inline">
   <label>View <select id="roll-span"><option value="4">1 bar</option><option value="8" selected>2 bars</option><option value="16">4 bars</option><option value="0">Whole clip</option></select></label>
   <label>Start beat <input id="roll-start" type="number" min="0" step="1" value="0"></label>
   <label>Grid <select id="roll-grid"></select></label>
   <button id="roll-down">Octave −</button><button id="roll-up">Octave +</button>
  </div>
  <p>Double-click to add a note. Drag to move it or drag the right edge to resize. Use [ and ] to select notes, arrows to move, and Shift + left or right to resize.</p>
  <canvas id="note-editor" class="piano-roll" tabindex="0" aria-label="Piano roll. Select notes with brackets. Arrow keys move. Shift and horizontal arrows resize. Delete removes a note."></canvas>
  <p id="roll-selection" role="status"></p>
  <div class="inline">
   <button id="roll-prev">Previous note</button><button id="roll-next">Next note</button>
   <label>Velocity <input type="number" id="roll-velocity" min="1" max="127" step="1"></label>
   <button id="roll-duplicate">Duplicate note</button><button id="roll-delete">Delete note</button>
  </div>
  <p>Double-click to add an automation point. Drag a point to edit it or right-click to remove it.</p>
  <div class="inline">
   <label>Automation <select id="curve-control"></select></label>
   <button id="curve-add">Add lane</button>
   <button id="curve-insert">Add point</button>
   <label>Curve <select id="curve-shape"><option value="step">Steps</option><option value="linear">Linear</option><option value="smooth">Smooth</option></select></label>
  </div>
  <canvas id="curve-editor" class="automation-curve" aria-label="Automation curve. Edit precise values in Automation point values."></canvas>
  <details id="curve-values"><summary>Automation point values</summary><div class="table-scroll"><table><thead><tr><th>Beat</th><th>Value</th><th>Curve to next</th><th></th></tr></thead><tbody id="curve-points"></tbody></table></div></details>
  <div class="inline"><button id="midi-import-button">Import MIDI file</button><input id="midi-file" type="file" accept=".mid,.midi" hidden><button id="midi-export-button">Export MIDI file</button></div>`;
 document.querySelector('#performance-memory').after(root);
 const $=s=>root.querySelector(s),roll=$('#note-editor'),curve=$('#curve-editor');
 const gridSelector=document.querySelector('#performance-grid'),control=$('#curve-control');
 const clip=()=>engine.state.performance,beats=()=>clip().bars*4;
 const start=()=>+$('#roll-start').value||0,span=()=>Math.min(+$('#roll-span').value||beats(),beats());
 const grid=()=>+gridSelector.value,snap=n=>Math.round(n/grid())*grid();
 const lane=()=>clip().lanes[control.value]||[];
 const family=()=>Object.keys(engine.state.parts||{}).length>1?engine.activePart:null;
 const xAt=(beat,w)=>(beat-start())/span()*w;
 const shown=n=>drag?.item===n?drag.preview:n;
 let lower=48,selected=null,drag=null,lastClip,lastFamily;
 for(const option of gridSelector.options)$('#roll-grid').add(option.cloneNode(true));
 $('#roll-grid').value=gridSelector.value;
 for(const [id,cfg]of Object.entries(controls))if(automatable(id,controls))control.add(new Option(cfg.label+' · '+id,id));
 control.value=controls['moog.cutoff']?'moog.cutoff':'cutoff';

 function allowed(){
  if(performanceUI.mode||engine.transport?.running||engine.transport?.starting){
   status('Stop playback or recording before editing the clip.',true);
   return false;
  }
  return true;
 }

 function commit(){
  // Validation clones and sorts notes. Keep the same selection across crossings.
  const index=selected?clip().notes.slice().sort((a,b)=>a.at-b.at).indexOf(selected):-1;
  engine.state.performance=validatePerformance(clip(),controls);
  selected=clip().notes[index]||null;
  engine.configure();
  performanceUI.render();
  engine.history?.flush();
 }

 function drawGrid({c,w,h}){
  const step=w/span()*grid()>=5?grid():1;
  for(let b=0;b<=span();b+=step){
   c.fillStyle=(start()+b)%4===0?'#657579':Number.isInteger(b)?'#465459':'#303b40';
   c.fillRect(Math.round(b/span()*w),0,1,h);
  }
 }
 function drawNotes(){
  const view=canvas(roll),{c,w,h}=view,row=h/rows;
  for(let i=0;i<rows;i++){
   c.fillStyle=[1,3,6,8,10].includes((lower+i)%12)?'#1c2329':'#252e35';
   c.fillRect(0,h-(i+1)*row,w,row-1);
  }
  drawGrid(view);
  c.fillStyle='#a4b5be';c.font='10px monospace';
  for(let i=0;i<rows;i++)if((lower+i)%12===0)c.fillText(pitch(lower+i),4,h-i*row-2);
  for(const original of clip().notes){
   const n=shown(original),x=xAt(n.at,w),y=h-(n.note-lower+1)*row;
   const width=Math.max(4,n.length/span()*w-1);
   c.globalAlpha=original===selected?1:.4+n.velocity*.6;
   c.fillStyle=original===selected?'#ffe1a0':'#e9ab68';
   c.fillRect(x,y+1,width,row-2);
   if(width>12){c.fillStyle='#4e3826';c.fillRect(x+width-4,y+3,1,row-6);}
   c.globalAlpha=1;
  }
  const n=shown(selected);
  $('#roll-selection').textContent=n?
   `${pitch(n.note)} · MIDI ${n.note} · Beat ${round(n.at)} · Length ${round(n.length)} · Note ${clip().notes.indexOf(selected)+1} of ${clip().notes.length}`:
   clip().notes.length?'Select a note to edit its pitch, timing and velocity.':'Double-click the grid or use Add note in Notes & motion.';
  $('#roll-velocity').value=n?Math.round(n.velocity*127):'';
  for(const id of ['roll-velocity','roll-duplicate','roll-delete'])$('#'+id).disabled=!n;
  for(const id of ['roll-prev','roll-next'])$('#'+id).disabled=!clip().notes.length;
  $('#roll-down').disabled=lower===0;$('#roll-up').disabled=lower===104;
 }

 function yAt(value,h){
  const cfg=controls[control.value];
  const norm=cfg.log?Math.log(value/cfg.min)/Math.log(cfg.max/cfg.min):(value-cfg.min)/(cfg.max-cfg.min);
  return (1-norm)*(h-16)+8;
 }
 function drawCurve(){
  const view=canvas(curve),{c,w,h}=view;
  drawGrid(view);
  const points=lane().map(shown);
  if(drag?.kind==='curve')points.sort((a,b)=>a.at-b.at);
  if(!points.length){
   c.fillStyle='#a4b5be';c.font='12px system-ui';
   c.fillText('Add a point to begin automation.',14,h/2+4);
   return;
  }
  c.strokeStyle='#80d6c1';c.lineWidth=1.5;c.beginPath();
  points.forEach((p,i)=>{
   const x=xAt(p.at,w),y=yAt(p.value,h);
   if(!i){c.moveTo(x,y);return;}
   const prev=points[i-1],px=xAt(prev.at,w);
   if(prev.curve==='smooth'||prev.curve==='linear'){
    for(let j=1;j<=24;j++){
     let t=j/24;
     if(prev.curve==='smooth')t=t*t*(3-2*t);
     c.lineTo(px+(x-px)*j/24,yAt(prev.value+(p.value-prev.value)*t,h));
    }
   }else{c.lineTo(x,yAt(prev.value,h));c.lineTo(x,y);}
  });
  c.lineTo(xAt(beats(),w),yAt(points.at(-1).value,h));c.stroke();
  for(const p of points){
   c.fillStyle='#e9ab68';c.beginPath();c.arc(xAt(p.at,w),yAt(p.value,h),5,0,Math.PI*2);c.fill();
  }
 }

 function renderPoints(){
  const body=$('#curve-points'),cfg=controls[control.value],points=lane();
  body.replaceChildren();
  if(!$('#curve-values').open)return;
  const fragment=document.createDocumentFragment();
  points.forEach((p,i)=>{
   const row=document.createElement('tr');
   for(const key of ['at','value']){
    const td=document.createElement('td'),input=document.createElement('input');
    Object.assign(input,{type:'number',value:p[key],min:key==='at'?0:cfg.min,max:key==='at'?beats():cfg.max,step:'any'});
    input.setAttribute('aria-label',`Automation point ${i+1} ${key}`);
    input.onchange=()=>{
     if(!allowed()||input.value===''){input.value=p[key];return;}
     const value=clamp(+input.value,+input.min,+input.max);
     if(key==='at'&&points.some(n=>n!==p&&n.at===value)){
      input.value=p.at;return status('There is already an automation point on this beat.',true);
     }
     p[key]=value;commit();
    };
    td.append(input);row.append(td);
   }
   const td=document.createElement('td'),shape=document.createElement('select');
   for(const v of ['step','linear','smooth'])shape.add(new Option(v,v));
   shape.value=p.curve||'step';shape.setAttribute('aria-label',`Automation point ${i+1} curve`);
   shape.onchange=()=>{if(!allowed()){shape.value=p.curve||'step';return;}p.curve=shape.value;commit();};
   td.append(shape);row.append(td);
   const remove=document.createElement('button'),cell=document.createElement('td');
   remove.textContent='Remove';remove.setAttribute('aria-label',`Remove automation point ${i+1}`);
   remove.onclick=()=>{if(!allowed())return;points.splice(i,1);commit();};
   cell.append(remove);row.append(cell);fragment.append(row);
  });
  body.append(fragment);
 }

 function render(){
  lastClip=clip();lastFamily=family();
  if(!lastClip.notes.includes(selected))selected=null;
  drag=null;
  for(const option of control.options)option.disabled=!automatable(option.value,controls,lastFamily);
  if(control.selectedOptions[0]?.disabled)control.value=[...control.options].find(o=>!o.disabled)?.value||'';
  const max=beats()-span();
  $('#roll-start').max=max;$('#roll-start').disabled=!max;
  $('#roll-start').value=clamp(Math.round(start()),0,max);
  $('#curve-add').disabled=!!lane().length;
  if(lane().length)$('#curve-shape').value=lane()[0].curve||'step';
  drawNotes();drawCurve();renderPoints();
 }
 function drawIfChanged(){
  if(clip()!==lastClip||family()!==lastFamily)render();
 }
 function reveal(){
  if(!selected)return;
  if(selected.note<lower||selected.note>=lower+rows)lower=clamp(Math.floor(selected.note/12)*12-12,0,104);
  if(selected.at<start()||selected.at>=start()+span())$('#roll-start').value=clamp(Math.floor(selected.at),0,beats()-span());
 }
 function stepSelection(delta){
  const list=clip().notes;
  if(!list.length)return;
  const from=selected?list.indexOf(selected):delta>0?-1:0;
  selected=list[(from+list.length+delta)%list.length];
  reveal();drawNotes();drawCurve();
 }
 function addNote(n){
  if(clip().notes.length>=512)return status('The loop holds up to 512 notes.',true);
  clip().notes.push(n);selected=n;reveal();commit();
 }
 function removeNote(){
  if(!selected||!allowed())return;
  clip().notes.splice(clip().notes.indexOf(selected),1);selected=null;commit();
 }
 function duplicate(){
  if(!selected||!allowed())return;
  const at=selected.at+selected.length;
  if(at+selected.length>beats())return status('Extend the clip or move the note earlier to fit a copy.',true);
  addNote({...selected,at});
 }
 $('#roll-prev').onclick=()=>stepSelection(-1);$('#roll-next').onclick=()=>stepSelection(1);
 $('#roll-delete').onclick=removeNote;$('#roll-duplicate').onclick=duplicate;
 $('#roll-velocity').onchange=e=>{
  if(!selected||!allowed()||!e.target.value)return drawNotes();
  selected.velocity=clamp(Math.round(+e.target.value),1,127)/127;commit();
 };
 $('#roll-down').onclick=()=>{lower=Math.max(0,lower-12);drawNotes();};
 $('#roll-up').onclick=()=>{lower=Math.min(104,lower+12);drawNotes();};
 $('#roll-span').onchange=render;$('#roll-start').onchange=render;
 $('#roll-grid').onchange=e=>{gridSelector.value=e.target.value;drawNotes();drawCurve();};
 gridSelector.addEventListener('change',()=>{$('#roll-grid').value=gridSelector.value;drawNotes();drawCurve();});

 const pitchAt=p=>lower+clamp(Math.floor((p.h-p.y)/p.h*rows),0,rows-1);
 function hit(p){
  const note=pitchAt(p);
  return clip().notes.findLast(n=>note===n.note&&p.x>=xAt(n.at,p.w)-2&&p.x<=xAt(n.at+n.length,p.w)+3);
 }
 roll.ondblclick=e=>{
  if(!allowed())return;
  const p=point(roll,e);
  if(hit(p))return;
  const at=clamp(snap(start()+p.x/p.w*span()),0,beats()-grid());
  addNote({at,note:pitchAt(p),length:grid(),velocity:.8});
 };
 roll.onpointerdown=e=>{
  if(e.button!==0||drag||!allowed())return;
  const p=point(roll,e);selected=hit(p)||null;roll.focus();
  if(selected){
   const edge=xAt(selected.at+selected.length,p.w);
   const resize=e.shiftKey||edge-p.x<Math.min(8,selected.length/span()*p.w*.33);
   drag={kind:'note',pointer:e.pointerId,p,item:selected,preview:{...selected},resize};
   roll.setPointerCapture(e.pointerId);
  }
  drawNotes();
 };
 roll.onpointermove=e=>{
  if(drag?.kind!=='note'||e.pointerId!==drag.pointer)return;
  const p=point(roll,e),delta=snap((p.x-drag.p.x)/p.w*span());
  const {item:n,preview}=drag;
  if(drag.resize)preview.length=Math.min(beats()-n.at,Math.max(grid(),n.length+delta));
  else{
   preview.at=clamp(n.at+delta,0,beats()-n.length);
   preview.note=clamp(n.note-Math.round((p.y-drag.p.y)/(p.h/rows)),0,127);
  }
  drawNotes();
 };
 roll.onkeydown=e=>{
  if(e.key==='['||e.key===']'){e.preventDefault();stepSelection(e.key==='['?-1:1);return;}
  if(!selected||!allowed())return;
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();removeNote();return;}
  if(!e.key.startsWith('Arrow'))return;
  e.preventDefault();
  const n=selected,direction=e.key==='ArrowUp'||e.key==='ArrowRight'?1:-1;
  if(e.key==='ArrowUp'||e.key==='ArrowDown')n.note=clamp(n.note+direction,0,127);
  else if(e.shiftKey)n.length=Math.min(beats()-n.at,Math.max(grid(),n.length+direction*grid()));
  else n.at=clamp(n.at+direction*grid(),0,beats()-n.length);
  reveal();commit();
 };

 function lanePoint(e){
  const p=point(curve,e),cfg=controls[control.value],v=clamp(1-(p.y-8)/(p.h-16),0,1);
  return {at:clamp(snap(start()+p.x/p.w*span()),0,beats()),
   value:cfg.log?cfg.min*(cfg.max/cfg.min)**v:cfg.min+(cfg.max-cfg.min)*v};
 }
 function nearest(e){
  const p=point(curve,e);
  let best=null,radius=e.pointerType==='touch'?16:9;
  for(const n of lane()){
   const distance=Math.hypot(xAt(n.at,p.w)-p.x,yAt(n.value,p.h)-p.y);
   if(distance<radius){best=n;radius=distance;}
  }
  return best;
 }
 function insertPoint({at,value}){
  const lanes=clip().lanes,points=lane();
  if(!points.length&&Object.keys(lanes).length>=32)return status('Remove a lane before adding another. The limit is 32.',true);
  if(points.length>=2048||Object.values(lanes).reduce((sum,list)=>sum+list.length,0)>=12000)
   return status('The automation limit was reached. Remove a point before adding another.',true);
  if(points.some(p=>p.at===at))return status('Drag the existing point to change its value on this beat.',true);
  points.push({at,value,curve:$('#curve-shape').value});
  lanes[control.value]=points;commit();
 }
 curve.ondblclick=e=>{if(allowed())insertPoint(lanePoint(e));};
 curve.onpointerdown=e=>{
  if(e.button!==0||drag||!allowed())return;
  const item=nearest(e);
  if(item){
   drag={kind:'curve',pointer:e.pointerId,item,preview:{...item}};
   curve.setPointerCapture(e.pointerId);
  }
 };
 curve.onpointermove=e=>{
  if(drag?.kind!=='curve'||e.pointerId!==drag.pointer)return;
  Object.assign(drag.preview,lanePoint(e));drawCurve();
 };
 curve.oncontextmenu=e=>{
  e.preventDefault();if(!allowed())return;
  const item=nearest(e);
  if(item){lane().splice(lane().indexOf(item),1);commit();}
 };
 // Preview edits during a drag. A lost pointer, patch change or cancellation leaves the clip intact.
 for(const el of [roll,curve]){
  el.onpointerup=e=>{
   if(!drag||e.pointerId!==drag.pointer)return;
   const {kind,item,preview}=drag;drag=null;
   if(!allowed()||Object.keys(preview).every(key=>item[key]===preview[key]))return render();
   if(kind==='curve'&&lane().some(n=>n!==item&&n.at===preview.at)){
    status('There is already an automation point on this beat.',true);render();return;
   }
   Object.assign(item,preview);
   if(kind==='note')reveal();
   commit();
  };
  el.onpointercancel=el.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)render();};
 }
 $('#curve-add').onclick=()=>{if(allowed())insertPoint({at:0,value:engine.params[control.value]});};
 $('#curve-insert').onclick=()=>{
  if(!allowed())return;
  const points=lane(),occupied=new Set(points.map(n=>n.at));
  let at=snap(Math.max(start(),(points.at(-1)?.at??(start()-grid()))+grid()));
  if(at>start()+span())at=start();
  while(occupied.has(at))at+=grid();
  if(at>start()+span())return status('Choose a finer grid or a different view to add a point.',true);
  insertPoint({at,value:engine.params[control.value]});
  $('#curve-values').open=true;
 };
 $('#curve-shape').onchange=()=>{
  if(!allowed())return render();
  if(!lane().length)return;
  for(const p of lane())p.curve=$('#curve-shape').value;
  commit();
 };
 control.onchange=render;
 $('#curve-values').ontoggle=renderPoints;
 $('#midi-import-button').onclick=()=>{if(allowed())$('#midi-file').click();};
 $('#midi-file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file||!allowed())return;
  try{
   if(file.size>8e6)throw new Error('Choose a Standard MIDI File smaller than 8 MB.');
   const parsed=parseMidi(await file.arrayBuffer());
   if(!allowed())return;
   if(engine.importMidi)engine.importMidi(parsed);
   else{
    const notes=parsed.tracks.flatMap(t=>t.notes);
    if(notes.length>512)throw new Error('This clip supports 512 notes. Import a shorter region.');
    const end=Math.max(...notes.map(n=>n.at+n.length),...parsed.tracks.map(t=>t.beats));
    if(end>32)throw new Error('This clip supports eight bars. Import a shorter region.');
    engine.state.performance=validatePerformance({...clip(),bars:[1,2,4,8].find(n=>n*4>=end)||8,notes,lanes:{}},controls);
    engine.set('tempo',parsed.tempo);commit();
   }
   const count=parsed.tracks.length;
   status(`Imported ${count} MIDI ${count===1?'track':'tracks'} at ${round(engine.params.tempo)} BPM. Later tempo changes are ignored.`);
  }catch(error){status(error.message,true);}
 };
 $('#midi-export-button').onclick=()=>{
  if(performanceUI.mode==='record')performanceUI.stop();
  const tracks=engine.exportMidi?.()||[{name:'Performance',channel:0,notes:clip().notes,beats:beats()}];
  if(!tracks.some(t=>t.notes.length))return status('Add notes to the shared phrase or an enabled part before exporting MIDI.',true);
  try{download(new Blob([writeMidi(tracks,engine.params.tempo)],{type:'audio/midi'}),'studio-performance.mid');}
  catch(error){status(error.message,true);}
 };
 engine.addEventListener('patchload',render);
 engine.addEventListener('patchchange',drawIfChanged);
 new ResizeObserver(()=>{drawNotes();drawCurve();}).observe(roll);
 render();
}
