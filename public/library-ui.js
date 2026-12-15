import {cleanName,uniqueName,metadata,matches,parseBank,packBank} from './library-bank.js';
import {createPreview} from './preset-preview.js';

export function setupLibrary({studio,entries,getSaved,writeSaved,capture,validate,convertArp,load,routeName,userLoadNote=studio==='tonto-studio'?'Loads the saved settings and phrase.':'Loads the saved settings and patch cables.'}){
 const dialog=document.createElement('dialog');dialog.id='patch-library';dialog.className='patch-library';dialog.setAttribute('aria-labelledby','library-title');
 dialog.innerHTML=`<header class="library-header">
  <h2 id="library-title">Patch library</h2>
  <button data-action="reset">Reset filters</button>
  <button data-action="close">Close</button>
 </header>
 <div class="library-filters">
  <label class="library-search">Search<input id="library-search" type="search" placeholder="Sound, instrument or technique" aria-controls="library-results"></label>
  <label>Category<select id="library-category"></select></label>
  <label>Instrument<select id="library-family"></select></label>
  <label>Play mode<select id="library-mode"></select></label>
  <label>Collection<select id="library-scope"><option value="all">All patches</option><option value="favorites">Favorites</option><option value="saved">My patches</option></select></label>
 </div>
 <div class="library-body">
  <div class="library-browser">
   <div class="library-meta"><p id="library-count" aria-live="polite"></p><span id="library-hint">↑ ↓ Browse · Space preview</span></div>
   <div id="library-results" role="group" aria-label="Patch results" aria-describedby="library-hint"></div>
   <nav class="library-pages" aria-label="Patch pages"><button data-action="previous">Previous</button><span id="library-page"></span><button data-action="next">Next</button></nav>
  </div>
  <section class="library-detail" aria-label="Selected patch">
   <div class="library-selection"><h3 id="library-name"></h3><button data-action="favorite" aria-pressed="false">Favorite</button></div>
   <p id="library-tags"></p>
   <div class="library-actions"><button data-action="load" class="primary">Load patch</button><button data-action="preview">Preview</button><button data-action="stop">Stop preview</button></div>
   <p id="library-description"></p><p id="library-play"></p><p id="library-load-note"></p>
   <details id="library-connections"><summary>Connections and memory</summary><ul id="library-routes"></ul></details>
   <div id="library-user-actions" class="library-actions" hidden><button data-action="edit">Edit name &amp; notes</button><button data-action="delete">Delete saved patch</button></div>
  </section>
 </div>
 <div class="library-feedback"><p id="library-status" role="status"></p><p class="library-footnote">Previews use reduced volume and a test signal for microphone patches.</p></div>
 <details id="library-save">
  <summary>Save current patch</summary>
  <form id="library-form">
   <label>Name<input id="library-save-name" required maxlength="100" value="My patch"></label>
   <label>Category<input id="library-save-category" maxlength="40" value="User"></label>
   <label>Tags, separated by commas<input id="library-save-tags" maxlength="360"></label>
   <label class="library-wide">Patch notes<textarea id="library-save-description" maxlength="1200" rows="2"></textarea></label>
   <div class="library-actions library-wide"><button type="submit" class="primary" id="library-save-submit">Save current patch</button><button type="button" data-action="new">Use current patch</button></div>
  </form>
 </details>
 <footer class="library-bank">
  <label>Export bank<select id="library-export-scope"><option value="saved">My patches</option><option value="favorites">Favorites</option><option value="filtered">Current search results</option></select></label>
  <button data-action="export">Download bank</button>
  <button data-action="import">Import bank</button><input id="library-import" type="file" accept=".json" hidden>
  <span>Banks include settings and phrases. Export audio takes separately.</span>
 </footer>`;
 document.body.append(dialog);const $=s=>dialog.querySelector(s),action=n=>$('[data-action="'+n+'"]');
 $('#library-connections').open=window.matchMedia('(min-width: 941px) and (min-height: 780px)').matches;
 const launch=document.createElement('button');launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-controls',dialog.id);launch.id='browse-library';launch.className='library-launch';launch.textContent='Browse library · '+entries.length+' patches';document.querySelector('#preset-note').after(launch);
 let favorites=new Set(),all=[],filtered=[],selected='',page=0,editing=null;
 const preferenceKey=studio+'-library-favorites';function readFavorites(){try{const raw=JSON.parse(localStorage.getItem(preferenceKey)||'[]');favorites=new Set(Array.isArray(raw)?raw.filter(x=>typeof x==='string'):[]);}catch{favorites=new Set();}}
 readFavorites();const notice=text=>{$('#library-status').textContent=text;},preview=createPreview(notice);
 const attempt=fn=>async(...args)=>{try{await fn(...args);}catch(e){notice(e.message||'This action could not finish.');}};
 function collect(){all=[...entries,...Object.entries(getSaved()).map(([name,patch])=>({id:'user:'+name,name,user:true,category:'User',family:'Saved',mode:patch.performance?.notes?.length?'Performance':'Keys',tags:[],description:'Saved in this browser.',play:'Load this memory to restore its settings.',...(patch.library?metadata(patch.library):{}),patch}))];}
 function filters(){return {query:$('#library-search').value,category:$('#library-category').value,family:$('#library-family').value,mode:$('#library-mode').value,scope:$('#library-scope').value};}
 function options(){for(const field of ['category','family','mode']){const select=$('#library-'+field),previous=select.value;select.replaceChildren(new Option('All',''));for(const name of [...new Set(all.map(p=>p[field]).filter(Boolean))].sort())select.add(new Option(name,name));select.value=[...select.options].some(o=>o.value===previous)?previous:'';}}
 function current(){return all.find(e=>e.id===selected);}
 function detail(){const e=current();for(const name of ['load','preview','favorite'])action(name).disabled=!e;$('#library-name').textContent=e?.name||'No matching patches';$('#library-description').textContent=e?.description||'Try another search or collection.';$('#library-play').textContent=e?.play!==e?.description?e?.play||'':'';$('#library-tags').textContent=e?[...new Set([e.family,e.mode,...e.tags||[]])].join(' · '):'';action('preview').disabled=!e||!!e.silent;action('favorite').setAttribute('aria-pressed',String(!!e&&favorites.has(e.id)));action('favorite').textContent=e&&favorites.has(e.id)?'★ Favorited':'☆ Favorite';$('#library-user-actions').hidden=!e?.user;$('#library-connections').hidden=!e;$('#library-load-note').textContent=!e?'':e.user?userLoadNote:e?.mode==='Performance'?'Includes a phrase and control changes. Loading replaces the current phrase. Press Play loop to hear it.':studio==='tonto-studio'?'Loads the sound and voltage sequence and keeps your current performance phrase.':'';
  const list=$('#library-routes');list.replaceChildren();if(!e)return;const lines=Object.entries(e.patch.routes).map(([d,s])=>routeName(s)+' → '+routeName(d));if(!lines.length)lines.push('Internal normal connections.');if(Object.keys(e.patch.matrix||{}).length)lines.push(Object.keys(e.patch.matrix).length+' EMS matrix pins.');if(e.patch.sequencer)lines.push('Voltage sequencer starts with this patch.');if(e.patch.performance?.notes?.length)lines.push(e.patch.performance.notes.length+' notes in the performance memory.');for(const line of lines){const li=document.createElement('li');li.textContent=line;list.append(li);}
 }
 const results=$('#library-results'),pageSize=24;
 function selectRow(button){
  if(button.dataset.entry!==selected){
   preview.stop();notice('');
   const previous=results.querySelector('[aria-pressed=true]');
   previous.tabIndex=-1;previous.setAttribute('aria-pressed','false');
   selected=button.dataset.entry;button.tabIndex=0;button.setAttribute('aria-pressed','true');
   detail();$('.library-detail').scrollTop=0;
  }
  button.focus({preventScroll:true});
  button.scrollIntoView({block:'nearest'});
 }
 function render(){
  const criteria=filters();
  filtered=all.filter(e=>matches(e,criteria,favorites));
  const pages=Math.ceil(filtered.length/pageSize);
  page=Math.max(0,Math.min(page,pages-1));
  const rows=filtered.slice(page*pageSize,(page+1)*pageSize);
  if(!rows.some(e=>e.id===selected))selected=rows[0]?.id||'';
  $('#library-count').textContent=filtered.length+' of '+all.length+' patches';
  $('#library-page').textContent=pages?'Page '+(page+1)+' / '+pages:'0 results';
  action('previous').disabled=page===0;action('next').disabled=page+1>=pages;
  const hadFocus=results.contains(document.activeElement);
  results.replaceChildren();
  for(const e of rows){
   const button=document.createElement('button');
   button.className='library-result';button.dataset.entry=e.id;
   button.setAttribute('aria-pressed',String(selected===e.id));button.tabIndex=selected===e.id?0:-1;
   const indicator=document.createElement('span'),title=document.createElement('strong'),sub=document.createElement('span');
   indicator.setAttribute('aria-hidden','true');
   title.textContent=(favorites.has(e.id)?'★ ':'')+e.name;
   sub.textContent=[...new Set([e.category,e.family,e.mode])].join(' · ');
   button.append(indicator,title,sub);
   button.onclick=()=>selectRow(button);
   results.append(button);
  }
  if(!rows.length){
   const message=document.createElement('p');
   message.textContent=criteria.scope==='favorites'&&!favorites.size?'Mark a patch as a favorite to find it here.':criteria.scope==='saved'&&!all.some(e=>e.user)?'Save the current patch or import a bank to get started.':'No results. Try a different search or reset the filters.';
   results.append(message);
  }
  detail();
  const active=results.querySelector('[aria-pressed=true]');
  if(active)results.scrollTop=Math.max(0,active.offsetTop-results.clientHeight+active.offsetHeight);
  if(hadFocus)(active||$('#library-search')).focus({preventScroll:true});
 }
 results.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  const rows=[...results.children],i=rows.indexOf(event.target);
  if(i<0)return;
  if(event.key===' '){
   event.preventDefault();
   if(!event.repeat)action('preview').click();
   return;
  }
  const target={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:rows.length-1}[event.key];
  if(target===undefined)return;
  event.preventDefault();
  if(rows[target])selectRow(rows[target]);
 });
 $('#library-search').onkeydown=event=>{
  if(event.key!=='ArrowDown')return;
  event.preventDefault();
  results.querySelector('[aria-pressed=true]')?.focus();
 };
 function resetFilters(scope){
  $('#library-scope').value=scope;
  for(const id of ['search','category','family','mode'])$('#library-'+id).value='';
 }
 action('reset').onclick=()=>{
  resetFilters('all');page=0;selected='';preview.stop();notice('');render();$('#library-search').focus();
 };
 function refresh(){collect();options();render();}
 launch.onclick=()=>{readFavorites();notice('');dialog.showModal();refresh();dialog.scrollTop=0;$('#library-search').focus();};action('close').onclick=()=>{preview.stop();dialog.close();};dialog.addEventListener('close',()=>preview.stop());dialog.addEventListener('cancel',()=>preview.stop());
 for(const field of ['search','category','family','mode','scope'])$('#library-'+field).addEventListener(field==='search'?'input':'change',()=>{preview.stop();notice('');page=0;selected='';render();});
 function turnPage(delta){
  preview.stop();notice('');page+=delta;render();results.querySelector('[aria-pressed=true]')?.focus();
 }
 action('previous').onclick=()=>turnPage(-1);action('next').onclick=()=>turnPage(1);
 action('preview').onclick=attempt(()=>preview.play(current()));action('stop').onclick=()=>{preview.stop();notice('Preview stopped.');};
 action('load').onclick=attempt(()=>{const e=current();if(!e)return;preview.stop();load(e);dialog.close();});
 action('favorite').onclick=attempt(()=>{const e=current();if(!e)return;const next=new Set(favorites);next.has(e.id)?next.delete(e.id):next.add(e.id);localStorage.setItem(preferenceKey,JSON.stringify([...next]));favorites=next;render();});
 function newForm(){editing=null;$('#library-save summary').textContent='Save current patch';$('#library-save-name').value='My patch';$('#library-save-category').value='User';$('#library-save-tags').value='';$('#library-save-description').value='';$('#library-save-submit').textContent='Save current patch';}
 action('new').onclick=newForm;action('edit').onclick=()=>{const e=current();editing=e.name;$('#library-save summary').textContent='Edit saved patch · '+e.name;$('#library-save').open=true;$('#library-save-name').value=e.name;$('#library-save-category').value=e.category;$('#library-save-tags').value=(e.tags||[]).join(', ');$('#library-save-description').value=e.description;$('#library-save-submit').textContent='Update saved memory';$('#library-save-name').focus();};
 $('#library-form').onsubmit=attempt(event=>{event.preventDefault();const saved=getSaved();if(editing&&!Object.hasOwn(saved,editing))throw new Error('That memory was removed. Choose Use current patch to save again.');const data=editing?saved[editing]:capture(),next=Object.assign(Object.create(null),saved);if(editing)delete next[editing];const name=uniqueName(cleanName($('#library-save-name').value),next),info=metadata({...data.library,category:$('#library-save-category').value,tags:$('#library-save-tags').value.split(',').map(t=>t.trim()).filter(Boolean),description:$('#library-save-description').value,mode:data.library?.mode||(data.performance?.notes?.length?'Performance':Object.values(data.routes).some(s=>['preamp','ef','arp.preamp','arp.ef','bridge.mic','bridge.env'].includes(s))||data.params.micLevel>0?'Microphone':'Keys')});next[name]={...validate(data),library:info};writeSaved(next);
  if(editing&&editing!==name)moveFavorite('user:'+editing,'user:'+name);
  selected='user:'+name;resetFilters('saved');page=Math.floor(Object.keys(next).indexOf(name)/pageSize);
  newForm();$('#library-save').open=false;refresh();results.querySelector('[aria-pressed=true]')?.focus();notice('Saved '+name+' in this browser. Download a bank for a backup.');});
 function moveFavorite(id,replacement){
  if(!favorites.delete(id))return;
  if(replacement)favorites.add(replacement);
  localStorage.setItem(preferenceKey,JSON.stringify([...favorites]));
 }
 action('delete').onclick=attempt(()=>{const e=current();if(!e?.user||!confirm('Delete saved patch “'+e.name+'” from this browser?'))return;const next=Object.assign(Object.create(null),getSaved());delete next[e.name];writeSaved(next);moveFavorite(e.id);if(editing===e.name)newForm();refresh();notice('Saved patch deleted. The current sound is unchanged.');});
 action('import').onclick=()=>$('#library-import').click();$('#library-import').onchange=attempt(async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;if(file.size>25000000)throw new Error('Choose a bank smaller than 25 MB.');const incoming=parseBank(JSON.parse(await file.text()),{studio,validate,convertArp}),next=Object.assign(Object.create(null),getSaved());for(const p of incoming){const name=uniqueName(p.name,next);next[name]={...p.patch,library:metadata(p)};}writeSaved(next);refresh();notice('Imported '+incoming.length+' patches. Existing names were kept; duplicates received a numbered suffix.');});
 action('export').onclick=attempt(()=>{collect();const scope=$('#library-export-scope').value,bank=scope==='saved'?all.filter(e=>e.user):scope==='favorites'?all.filter(e=>favorites.has(e.id)):all.filter(e=>matches(e,filters(),favorites));if(!bank.length)throw new Error('No patches in this selection.');if(bank.length>256)throw new Error('Narrow the selection to 256 patches or fewer.');const url=URL.createObjectURL(new Blob([JSON.stringify(packBank(studio,bank),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=studio+'.patchbank.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('Downloaded '+bank.length+' patches.');});
 window.addEventListener('storage',()=>{if(dialog.open)queueMicrotask(()=>{readFavorites();refresh();});});
 return {refresh};
}
