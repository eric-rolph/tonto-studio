import {partDefaults} from './parts.js';
import {validatePerformance} from './performance-model.js';
import {midiClipBars} from './midi-file.js';
export function setupParts({engine,performanceUI,status,controls,ids=['moog','buchla','arp','ems','euro']}){
 const root=document.createElement('section');root.className='studio-editor';root.id='instrument-parts';const partName=id=>({arp:'ARP 2600',moog:'Moog',ems:'EMS',buchla:'Buchla',euro:'Eurorack'}[id]||id.toUpperCase());
 root.innerHTML=`
  <div class="edit-head"><h2>Instrument parts</h2><label>Edit / play <select id="part-focus"><option value="">Shared keyboard</option>${ids.map(id=>`<option value="${id}">${partName(id)}</option>`).join('')}</select></label></div>
  <div id="part-overview" role="group" aria-label="Select a keyboard or cabinet">${['',...ids].map(id=>`<button data-part="${id}"><strong>${id?partName(id):'Shared'}</strong><span></span></button>`).join('')}</div>
  <div id="part-settings" hidden>
   <div class="editor-toolbar">
    <label><input id="part-enabled" type="checkbox"> Independent part</label>
    <label>MIDI channel <input id="part-channel" type="number" min="1" max="16"></label>
    <label><input id="part-mute" type="checkbox"> Mute</label><label><input id="part-solo" type="checkbox"> Solo</label>
   </div>
   <div class="editor-toolbar edit-secondary">
    <label>Clip <select id="part-clip"></select></label><label>Name <input id="part-name" maxlength="80"></label>
    <div class="edit-actions"><button id="clip-new">New clip</button><button id="clip-copy">Duplicate</button><button id="clip-delete">Delete clip</button></div>
   </div>
   <div class="editor-toolbar">
    <label>Playback <select id="part-mode"><option value="clip">Selected clip</option><option value="chain">Pattern chain</option></select></label>
    <button id="chain-add">Append clip to chain</button>
   </div>
   <ol id="part-chain" aria-label="Playback order"></ol>
  </div>
  <p id="part-summary" role="status"></p>`;
 document.querySelector('#performance-memory').before(root);const $=s=>root.querySelector(s);let current='',lastState=engine.state,loading=false;
 const part=()=>engine.state.parts[current],selected=()=>part()?.clips.find(c=>c.id===part().active);
 function busy(){if(performanceUI.mode||engine.transport?.running||engine.transport?.starting){status('Stop playback or recording before changing the part or clip.',true);render();return true;}return false;}
 const originalConfigure=engine.configure.bind(engine);engine.configure=()=>{if(!loading&&lastState===engine.state){if(current&&selected())selected().performance=structuredClone(engine.state.performance);else if(!current)engine.state.sharedPerformance=structuredClone(engine.state.performance);}lastState=engine.state;originalConfigure();};
 function focus(id){current=id;engine.activePart=id||null;engine.state.partFocus=id;if(id&&selected())engine.state.performance=structuredClone(selected().performance);else engine.state.performance=structuredClone(engine.state.sharedPerformance||engine.state.performance);performanceUI.render();engine.dispatchEvent(new Event('patchchange'));render();}
 function change(run){if(busy())return;engine.history?.flush();run();loading=true;engine.configure();loading=false;engine.history?.flush();render();}
 const selectors=[...root.querySelectorAll('[data-part]')];
 for(const button of selectors)button.onclick=()=>{
  if(button.dataset.part===current)return;
  $('#part-focus').value=button.dataset.part;
  $('#part-focus').dispatchEvent(new Event('change',{bubbles:true}));
 };
 function render(){
  const p=part();$('#part-focus').value=current;
  for(const button of selectors){
   const id=button.dataset.part,part=engine.state.parts[id];
   button.setAttribute('aria-pressed',String(id===current));
   button.classList.toggle('part-live',!!part?.enabled&&!part.mute);
   button.querySelector('span').textContent=part?
    `Ch ${part.channel} · ${!part.enabled?'Off':part.mute?'Muted':part.solo?'Solo':'On'}`:'Keyboard bus';
  }
  $('#part-settings').hidden=!p;
  for(const el of $('#part-settings').querySelectorAll('input,button,select'))el.disabled=!p;
  if(!p){$('#part-clip').replaceChildren();$('#part-chain').replaceChildren();$('#part-summary').textContent='Choose a cabinet to give it an independent MIDI channel and clips. Patched pitch and gate inputs keep their cable connections.';return;}
  $('#part-enabled').checked=p.enabled;$('#part-channel').value=p.channel;$('#part-mute').checked=p.mute;$('#part-solo').checked=p.solo;$('#part-mode').value=p.mode;$('#part-clip').replaceChildren(...p.clips.map(c=>new Option(c.name,c.id)));$('#part-clip').value=p.active;$('#part-name').value=selected().name;
  $('#clip-delete').disabled=p.clips.length===1;
  $('#clip-new').disabled=$('#clip-copy').disabled=p.clips.length>=16;
  $('#chain-add').disabled=p.chain.length>=32;$('#part-chain').replaceChildren();p.chain.forEach((id,i)=>{const li=document.createElement('li'),label=document.createElement('span');label.textContent=p.clips.find(c=>c.id===id)?.name+' ';li.append(label);for(const [text,act]of [['↑',()=>{if(i)[p.chain[i-1],p.chain[i]]=[p.chain[i],p.chain[i-1]];}],['↓',()=>{if(i<p.chain.length-1)[p.chain[i+1],p.chain[i]]=[p.chain[i],p.chain[i+1]];}],['Remove',()=>{if(p.chain.length>1)p.chain.splice(i,1);}]]){const b=document.createElement('button');b.textContent=text;b.setAttribute('aria-label',`${text} chain slot ${i+1}`);b.disabled=text==='↑'?i===0:text==='↓'?i===p.chain.length-1:p.chain.length===1;
    b.onclick=()=>change(act);li.append(b);}$('#part-chain').append(li);});$('#part-summary').textContent=`${p.enabled?'Enabled':'Disabled'} · MIDI ${p.channel} · ${p.clips.length}/16 clips · ${p.chain.length}/32 chain slots. ${p.enabled?'Play together includes this part.':'Enable Independent part to include this clip in Play together.'}`;}
 $('#part-focus').onchange=e=>{if(busy())return;if(current&&selected())selected().performance=structuredClone(engine.state.performance);else engine.state.sharedPerformance=structuredClone(engine.state.performance);focus(e.target.value);};
 for(const key of ['enabled','channel','mute','solo','mode'])$('#part-'+key).onchange=e=>change(()=>{part()[key]=e.target.type==='checkbox'?e.target.checked:key==='channel'?Math.max(1,Math.min(16,Math.round(+e.target.value||1))):e.target.value;engine.dropNotes?.(()=>true);});
 $('#part-clip').onchange=e=>change(()=>{selected().performance=structuredClone(engine.state.performance);part().active=e.target.value;engine.state.performance=structuredClone(selected().performance);performanceUI.render();});
 $('#part-name').onchange=e=>change(()=>selected().name=e.target.value.trim()||'Untitled clip');
 function add(copy){change(()=>{const p=part();if(p.clips.length>=16)return status('This part already has 16 clips.',true);const c={id:crypto.randomUUID(),name:copy?selected().name+' copy':'Clip '+(p.clips.length+1),performance:copy?structuredClone(engine.state.performance):partDefaults([current])[current].clips[0].performance};p.clips.push(c);p.active=c.id;engine.state.performance=structuredClone(c.performance);performanceUI.render();});}
 $('#clip-new').onclick=()=>add(false);$('#clip-copy').onclick=()=>add(true);$('#clip-delete').onclick=()=>change(()=>{const p=part();if(p.clips.length===1)return status('Keep at least one clip in each part.',true);p.clips=p.clips.filter(c=>c.id!==p.active);p.chain=p.chain.filter(id=>id!==p.active);p.active=p.clips[0].id;if(!p.chain.length)p.chain=[p.active];engine.state.performance=structuredClone(selected().performance);performanceUI.render();});
 $('#chain-add').onclick=()=>change(()=>{if(part().chain.length>=32)return status('The chain holds up to 32 slots.',true);part().chain.push(part().active);});
 engine.routeMidiOn=(note,velocity,id,channel)=>{const targets=ids.filter(k=>engine.state.parts[k].enabled&&engine.state.parts[k].channel===channel+1);if(targets.length)for(const k of targets)engine.on(note,velocity,id+'|'+k,k);else engine.on(note,velocity,id,false);};engine.routeMidiOff=id=>{engine.off(id);for(const k of ids)engine.off(id+'|'+k);};
 engine.importMidi=parsed=>{
  if(busy())return;
  const next=structuredClone(engine.state.parts),assigned=new Map();
  // Reserve matching channels first so a new channel never displaces a later match.
  for(const {channel}of parsed.tracks){
   const match=ids.find(id=>next[id].channel===channel+1);
   if(match)assigned.set(channel,match);
  }
  let first;
  for(const track of parsed.tracks){
   if(!assigned.has(track.channel)){
    const free=ids.filter(id=>![...assigned.values()].includes(id));
    if(!free.length)throw new Error(`Choose a MIDI file with up to ${ids.length} independent channels. No MIDI was imported.`);
    assigned.set(track.channel,free.find(id=>!next[id].enabled)||free[0]);
   }
   const id=assigned.get(track.channel),part=next[id],bars=midiClipBars(track);
   first??=id;
   if(bars.length+part.clips.length>16)throw new Error(`${id.toUpperCase()} needs ${bars.length} new clips. Remove clips first. No MIDI was imported.`);
   let start=0;
   const additions=bars.map((length,index)=>{
    const end=start+length*4;
    const notes=track.notes.filter(n=>n.at<end&&n.at+n.length>start)
     .map(n=>({...n,at:Math.max(0,n.at-start),length:Math.min(end,n.at+n.length)-Math.max(start,n.at)}));
    if(notes.length>512)throw new Error('A MIDI segment exceeds 512 notes. No MIDI was imported.');
    start=end;
    const suffix=bars.length>1?' / '+(index+1):'';
    const name=(track.name||'MIDI channel '+(track.channel+1)).slice(0,80-suffix.length)+suffix;
    return {id:crypto.randomUUID(),name,performance:validatePerformance({bars:length,notes,lanes:{},countIn:0,click:false},controls)};
   });
   part.enabled=true;part.channel=track.channel+1;
   part.clips.push(...additions);part.active=additions[0].id;
   part.chain=additions.map(c=>c.id);part.mode=additions.length>1?'chain':'clip';
  }
  engine.history?.flush();
  engine.dropNotes?.(()=>true);
  engine.state.parts=next;
  loading=true;
  try{engine.set('tempo',parsed.tempo);focus(first);engine.configure();}
  finally{loading=false;}
  engine.history?.flush();
 };
 engine.exportMidi=()=>{
  if(current&&selected())selected().performance=structuredClone(engine.state.performance);
  const enabled=ids.filter(id=>engine.state.parts[id].enabled);
  if(!enabled.length){
   const clip=engine.state.performance;
   return [{name:current?selected().name:'Shared performance',channel:current?part().channel-1:0,notes:clip.notes,beats:clip.bars*4}];
  }
  return enabled.map(id=>{
   const p=engine.state.parts[id],chain=p.mode==='chain'?p.chain:[p.active],notes=[];
   let offset=0;
   for(const key of chain){
    const c=p.clips.find(c=>c.id===key);
    notes.push(...c.performance.notes.map(n=>({...n,at:n.at+offset})));
    offset+=c.performance.bars*4;
   }
   return {name:p.mode==='chain'?id.toUpperCase():p.clips.find(c=>c.id===p.active).name,channel:p.channel-1,notes,beats:offset};
  });
 };
 engine.addEventListener('patchload',()=>{lastState=engine.state;focus(ids.includes(engine.state.partFocus)?engine.state.partFocus:'');});render();return {render};
}
