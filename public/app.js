import {setupTracing,setupMatrixNavigation} from './rack-ui.js';
import {setupKeyboard} from './keyboard.js';
import {setupFinder} from './finder.js';
import {setupDesk, setupMixer} from './desk.js';
import {setupControls} from './control-ui.js';
import {setupHardware} from './hardware-ui.js';
import {setupCalibration} from './calibration-ui.js';
import {setupOutput} from './output-ui.js';
import {setupParts} from './parts-ui.js';
import {setupTransport} from './transport-ui.js';
import {setupPerformanceEditor} from './performance-editor.js';
import {setupTapeEditing} from './tape-edit.js';
import {setupRecovery} from './recovery.js';
import {setupLibrary} from './library-ui.js';
import {studioLibrary,arpToTonto} from './preset-library.js';
import {cleanName,uniqueName} from './library-bank.js';
import {setupPerformance} from './performance-ui.js';
import {setupHistory} from './history.js';
import {setupInterface} from './interface.js';
import {setupSessions} from './session.js';
import {Engine} from './engine.js';
import {Tape,download} from './tape.js';
import {PatchBay} from './patchbay.js';
import {families,panels,ports,controls,defaults,presets,validatePatch,matrixSources,matrixDestinations,matrixLabels,arpPresets} from './model.js';
import {cableIssues} from './bus.js';
import {setupTape} from './tape-ui.js';
import {referenceRecipes} from './reference-recipes.js';
import {setupLiveSignal} from './live-signal.js';
import {setupSequencer} from './sequencer-ui.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const engine=new Engine(),tape=new Tape(engine);
let meter={peak:0,mic:0,step:0},micBusy=false,users=Object.create(null);
function status(message,error=false){$('#status').textContent=message;$('#status').classList.toggle('error',error);}
function safe(fn){return async(...args)=>{try{return await fn(...args);}catch(e){status(e.message||String(e),true);}};}
function fmt(v,c){if(c.unit==='Hz')return v>=1000?(v/1000).toFixed(1)+' kHz':v.toFixed(v<10?1:0)+' Hz';if(c.unit==='s')return v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s';if(c.unit==='st'||c.unit==='ct')return (v>0?'+':'')+v.toFixed(0)+(c.unit==='ct'?' ¢':' st');if(c.unit==='×'||c.unit==='V')return v.toFixed(2)+' '+c.unit;return Math.round(v*100)+'%';}
function control(id){const c=controls[id];if(c.unit==='processor')return `<label class="model-choice">${c.label}<select data-param="${id}">${['Filter bank','Low-pass','Band-pass','High-pass','Vocoder','Frequency shift','Phaser'].map((label,i)=>`<option value="${i}">${label}</option>`).join('')}</select></label>`;if(c.unit==='switch')return `<label class="toggle"><input type="checkbox" data-param="${id}">${c.label}</label>`;if(['scale','root'].includes(c.unit)){const options=c.unit==='scale'?['Chromatic','Major','Minor','Major pentatonic']:['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];return `<label class="model-choice">${c.label}<select data-param="${id}">${options.map((label,i)=>`<option value="${i}">${label}</option>`).join('')}</select></label>`;}if(c.unit==='model')return `<label class="model-choice">${c.label}<select data-param="${id}"><option value="0">FM pair</option><option value="1">Harmonic</option><option value="2">Metal / noise</option></select></label>`;
 const pos=c.log?Math.log(c.value/c.min)/Math.log(c.max/c.min):(c.value-c.min)/(c.max-c.min);
 return `<div class="control" title="${c.label}. Double-click to reset."><span>${c.label}</span><i class="dial" data-dial="${id}" style="--turn:${-135+pos*270}deg"></i><input type="range" data-param="${id}" aria-label="${id}: ${c.label}" min="${c.log?0:c.min}" max="${c.log?1:c.max}" step="${c.log?.001:(c.max-c.min)/1000}" value="${c.log?pos:c.value}"><button data-value="${id}" title="Enter an exact value" aria-label="Set ${id} precisely">${fmt(c.value,c)}</button></div>`;
}
const fullName=id=>families[ports[id].family].name+' · '+ports[id].name;
function jack(p){return `<div class="jack-wrap"><button class="jack ${p.direction} connector-${p.connector} signal-${p.kind}" data-jack="${p.id}" data-type="${p.direction}" aria-label="${p.direction}: ${fullName(p.id)}" title="${p.kind} / ${p.connector}${p.normal?' / normal: '+fullName(p.normal):''}"></button><span>${p.name}</span></div>`;}
function panelPorts(f){return ['output','input'].map(type=>`<div class="port-bank"><span class="bank-label">${type==='output'?'OUTPUTS ↑':'INPUTS ↓'}</span><div class="jacks">${Object.values(ports).filter(p=>(f==='tools'?(p.family==='tools'||['bridge.seq','bridge.clock'].includes(p.id)):p.family===f&&!['bridge.seq','bridge.clock'].includes(p.id))&&p.direction===type).map(jack).join('')}</div></div>`).join('');}
const titles={fx:['SPECTRAL STUDIO','FILTER BANK / MULTIMODE / VOCODER'],tools:['SEQUENCER & UTILITIES','THREE ROWS / CONTROL VOLTAGES / AUDIO'],bridge:['MASTER CONSOLE','CV / GATE / AUDIO'],moog:['MOOG','SYSTEM 55 · EAST COAST'],buchla:['BUCHLA','200 SERIES · WEST COAST'],arp:['ARP 2600','SEMI-MODULAR'],ems:['EMS VCS3','MATRIX / TRAPEZOID'],euro:['EURORACK','MACRO / RESONATOR / GRAINS']};
const order=['bridge','tools','moog','buchla','arp','ems','euro','fx'];
$('#cabinets').innerHTML=order.map((f,i)=>{
 const [name,sub]=titles[f],main=panels[f].map(g=>`<section class="module"><h3>${g.title}</h3><div class="controls">${g.ids.map(control).join('')}</div></section>`).join('');
 const more=f==='arp'?`<details class="advanced"><summary>Full 2600 controls</summary><div class="controls">${Object.keys(controls).filter(k=>k.startsWith('arp.')&&!panels.arp.some(g=>g.ids.includes(k))&&!['arp.level','arp.pan','arp.rear','arp.master'].includes(k)).map(control).join('')}</div><label>2600 patch library <select id="arp-preset"><option value="">Choose a 2600 patch…</option>${Object.keys(arpPresets).map(k=>`<option>${k}</option>`).join('')}</select></label></details>`:'';
 const special=f==='fx'?'<div class="spectral-help"><p>Filter audio normally receives the Moog voice. Vocoder modulator receives MIC OUT; carrier receives Moog saw. Replace either with any cabinet output.</p><div class="band-meters" aria-label="Vocoder analysis bands">'+Array.from({length:12},(_,i)=>`<meter data-band="${i}" min="0" max="1" value="0" aria-label="Vocoder band ${i+1} envelope"></meter>`).join('')+'</div><p>Monitor selects this cabinet’s audible output. All processing outputs remain available at their jacks.</p></div>':f==='bridge'?'<div class="bridge-extra"><label>Microphone <select id="mic-device"><option value="">Default input</option></select></label><meter id="mic-meter" min="0" max="1" value="0" aria-label="Microphone level"></meter><span id="mic-note">Microphone off</span><label>Mains <select id="mains"><option value="60">60 Hz</option><option value="50">50 Hz</option></select></label></div>':f==='ems'?'<div class="matrix-tools"><h3>16 × 16 PIN MATRIX</h3><label>Pin strength <select id="pin-strength"><option value="1">Full</option><option value=".5">Half</option><option value="-1">Inverted</option></select></label><button id="clear-matrix">Clear pins</button></div><div class="matrix-scroll"><div id="matrix"></div></div><div class="joystick-section"><div id="joystick" tabindex="0" role="group" aria-label="Joystick. Arrow keys move; Home centers."><span></span></div><div><h3>JOYSTICK</h3><p>X and Y are available at the matrix and output jacks.</p><output id="joy-readout">X 0.0 V / Y 0.0 V</output><button id="center-joy">Center</button></div></div>':'';
 return `<article id="cab-${f}" class="cabinet ${f}"><header class="cabinet-header"><div><span class="cabinet-number">${f==='bridge'?'BUS':f==='tools'?'SEQ':String(i-1).padStart(2,'0')}</span><h2>${name}</h2><small>${sub}</small></div>${f==='bridge'?'<span class="chassis-meta">1 V/OCT · 5 V GATE</span>':`<label class="ground"><input type="checkbox" data-ground="${f}" checked><span>GROUND</span></label>`}</header><div class="module-row">${main}</div>${more}${special}<div class="port-surface">${panelPorts(f)}</div>${['bridge','tools'].includes(f)?'':`<div class="cabinet-output"><label>LEVEL <input type="range" data-param="${f}.level" min="0" max="1" step=".01" value="${defaults[f+'.level']}"></label><label>PAN <input type="range" data-param="${f}.pan" min="-1" max="1" step=".01" value="0"></label><label>REAR <input type="range" data-param="${f}.rear" min="0" max="1" step=".01" value="0"></label><span>${f==='fx'?'AUDIO / CV':f==='buchla'?'1.2 V/OCT · 10 V PULSE':f==='moog'?'1 V/OCT · S-TRIG':f==='ems'?'VARIABLE CV · PIN MATRIX':'1 V/OCT · V-TRIG'}</span></div>`}</article>`;
}).join('');
$('#cab-tools .module-row').before($('.sequencer'));
const sequenceUI=setupSequencer({engine,root:$('.sequencer'),power,safe,status});
// Keep the shorter Eurorack cabinet beside the performance and routing controls.
const side=document.createElement('div');side.className='side-stack';$('#cab-euro').before(side);side.append($('#cab-euro'),$('.routing-console'));
const dock=document.createElement('button');dock.id='dock-keys';dock.textContent='Dock keys';dock.setAttribute('aria-pressed','false');$('.performance-top').append(dock);dock.onclick=()=>{const on=$('.performance').classList.toggle('docked');dock.textContent=on?'Undock keys':'Dock keys';dock.setAttribute('aria-pressed',String(on));document.body.classList.toggle('keyboard-docked',on);};
const syncControls=setupControls(engine,fmt);
function sync(){
 syncControls();
 for(const id of ['master','expression','tempo','swing','mains'])$('#'+id).value=engine.params[id];$('#octave').textContent='OCT '+Math.round(engine.params.octave);$('#mode').value=engine.state.mode;$$('[data-ground]').forEach(el=>el.checked=engine.state.grounds[el.dataset.ground]);$('#mode-note').textContent=engine.state.mode==='modern'?'Pitch, triggers and connectors adapt automatically.':'Fit adapters and converters in the cable inspector.';sequenceUI.sync();syncMatrix();syncJoy();}
for(const id of ['master','expression','tempo','swing','mains'])$('#'+id).oninput=()=>{engine.set(id,+$('#'+id).value);};
engine.addEventListener('parameter',e=>{const {key,value}=e.detail;if(['master','expression','tempo','swing','mains'].includes(key)&&document.activeElement!==$('#'+key))$('#'+key).value=value;});
for(const el of $$('[data-ground]'))el.onchange=()=>{engine.state.grounds[el.dataset.ground]=el.checked;engine.configure();renderRoutes();};
$('#mode').onchange=()=>{engine.state.mode=$('#mode').value;engine.configure();sync();renderRoutes();};
const sources=Object.values(ports).filter(p=>p.direction==='output'),destinations=Object.values(ports).filter(p=>p.direction==='input');
for(const p of sources)$('#route-source').add(new Option(fullName(p.id),p.id));for(const p of destinations)$('#route-dest').add(new Option(fullName(p.id),p.id));
const sourceNames=Object.fromEntries(sources.map(p=>[p.id,fullName(p.id)])),destNames=Object.fromEntries(destinations.map(p=>[p.id,fullName(p.id)]));
function doPatch(dest,source){engine.patch(dest,source);sequenceUI.sync();patchBay.draw();renderRoutes();const issues=source?cableIssues(source,dest,engine.state.cables[dest],engine.state):[];status(source?`${fullName(source)} → ${fullName(dest)}.${issues.length?' '+issues.join('. ')+'.':''}${source.includes('mic')&&!engine.micStream?' Enable mic to send audio.':''}`:'Cable removed; normal connection restored.');}
const patchBay=new PatchBay({rack:$('#rack'),cables:$('#cables'),hint:$('#patch-hint'),routes:()=>engine.routes,onPatch:doPatch,status,sourceNames,destNames});
$('#connect-route').onclick=()=>doPatch($('#route-dest').value,$('#route-source').value);
$('#patch-mic').onclick=()=>{$('#cab-bridge').scrollIntoView({block:'center',behavior:'instant'});patchBay.begin($('[data-jack="bridge.mic"]'));};
$('#clear-patch').onclick=()=>{engine.state.routes={};engine.state.cables={};engine.configure();sequenceUI.sync();patchBay.cancel();patchBay.draw();renderRoutes();status('Patch cables removed. Normal connections restored.');};
$('#toggle-cables').onclick=()=>{const hidden=$('#rack').classList.toggle('hide-cables');$('#toggle-cables').textContent=hidden?'Show cables':'Hide cables';$('#toggle-cables').setAttribute('aria-pressed',String(hidden));};
function renderRoutes(){
 const routes=Object.entries(engine.routes), first=routes[0];
 const summary=first ? sourceNames[first[1]]+' → '+destNames[first[0]] : 'Normal connections';
 $('#patch-path span').textContent=first ? families[ports[first[1]].family].name+' → '+families[ports[first[0]].family].name : summary;
 $('#patch-path strong').textContent=routes.length===1?'1 cable':routes.length+' cables';
 $('#patch-path').title=summary+' · Inspect cables';
 const root=$('#route-list');root.replaceChildren();$('#cable-count').textContent=routes.length===1?'1 CABLE':routes.length+' CABLES';for(const [dest,source]of Object.entries(engine.routes)){
 const card=document.createElement('div');card.className='route-card';const title=document.createElement('strong');title.textContent=fullName(source)+' → '+fullName(dest);card.append(title);const settings=engine.state.cables[dest]||={gain:1};
 const row=document.createElement('div');row.className='inline';for(const [key,label]of [['adapter','Adapter'],['scale','Pitch scaler'],['trigger','Trigger converter']]){const l=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=!!settings[key];cb.onchange=()=>{settings[key]=cb.checked;engine.configure();renderRoutes();};l.append(cb,document.createTextNode(label));row.append(l);}
 const label=document.createElement('label');label.textContent='Gain ';const gain=document.createElement('input');gain.type='number';gain.min=-2;gain.max=2;gain.step=.01;gain.value=settings.gain??1;gain.setAttribute('aria-label','Cable gain to '+fullName(dest));gain.onchange=()=>{if(gain.value!=='')settings.gain=Math.max(-2,Math.min(2,+gain.value));gain.value=settings.gain;engine.configure();};label.append(gain);row.append(label);const remove=document.createElement('button');remove.textContent='Unplug';remove.onclick=()=>doPatch(dest,null);row.append(remove);card.append(row);
 const note=document.createElement('p'),issues=cableIssues(source,dest,settings,engine.state);note.textContent=issues.length?issues.join(' · '):engine.state.mode==='modern'?'Connected · automatic conversion':'Connected · manual conversion';note.className=issues.length?'connection-warning':'connection-ok';card.append(note);root.append(card);
 }if(!root.children.length){const p=document.createElement('p');p.textContent='No patch cables. Cabinet normal connections are active.';root.append(p);}}
function showWorkingPatch(name) {
 const select=$('#preset');
 let current=select.querySelector('[value="working"]');
 if(!current){current=new Option(name,'working');current.disabled=true;select.prepend(current);}
 current.textContent=name;
 select.value='working';
}
function fillPresets(){const select=$('#preset');select.replaceChildren();const factory=document.createElement('optgroup');factory.label='Studio patches';for(const p of presets)factory.append(new Option(p.name,p.name));select.append(factory);const expanded=document.createElement('optgroup');expanded.label='Instrument & performance library';for(const entry of studioLibrary.filter(e=>!e.id.startsWith('studio-')&&!e.id.startsWith('reference-')))expanded.append(new Option(entry.name,'library:'+entry.id));select.append(expanded);const studies=document.createElement('optgroup');studies.label='Reference studies · starting patches';for(const r of referenceRecipes)studies.append(new Option(r.name,'reference:'+r.id));select.append(studies);if(Object.keys(users).length){const group=document.createElement('optgroup');group.label='Saved in this browser';for(const name of Object.keys(users))group.append(new Option(name,'user:'+name));select.append(group);}}
try{const data=JSON.parse(localStorage.getItem('tonto-patches')||'{}');for(const [name,p]of Object.entries(data))try{users[name]={...validatePatch(p),...(p.library?{library:p.library}:{})};}catch{}}catch{}
function load(patch,note,keepPerformance=false,workingName){
 engine.stopPerformance?.();
 engine.history?.flush();
 if(workingName)showWorkingPatch(workingName);
 else if(engine.history?.applying)showWorkingPatch('Restored edit');
 else $('#preset option[value="working"]')?.remove();
 if(keepPerformance)patch={...patch,performance:structuredClone(engine.state.performance),sharedPerformance:structuredClone(engine.state.sharedPerformance),parts:structuredClone(engine.state.parts),partFocus:engine.state.partFocus,calibration:structuredClone(engine.state.calibration)};engine.load(patch);engine.history?.flush();patchBay.cancel();sync();patchBay.draw();renderRoutes();$('#preset-note').textContent=note;status('Patch loaded.');}
$('#preset').onchange=()=>{const entry=studioLibrary.find(e=>'library:'+e.id===$('#preset').value);if(entry){load(entry.patch,[...new Set([entry.description,entry.play])].filter(Boolean).join(' '),entry.mode!=='Performance');return;}const value=$('#preset').value,p=presets.find(p=>p.name===value),r=referenceRecipes.find(r=>'reference:'+r.id===value);load(p?.patch||r?.patch||users[value.slice(5)],p?.note||r?.description||'Saved patch.',!!p||!!r);};
window.addEventListener('storage',e=>{if(e.key!=='tonto-patches')return;try{const current=$('#preset').value;users=Object.create(null);for(const [name,p]of Object.entries(JSON.parse(e.newValue||'{}')))try{users[name]={...validatePatch(p),...(p.library?{library:p.library}:{})};}catch{}fillPresets();$('#preset').value=current;if(!$('#preset').value)showWorkingPatch('Current patch');}catch{}});
function writeMemories(next){const current=$('#preset').value;localStorage.setItem('tonto-patches',JSON.stringify(next));users=next;fillPresets();$('#preset').value=current;if(!$('#preset').value)showWorkingPatch('Current patch');}
$('#save-patch').onclick=safe(()=>{const requested=prompt('Name this patch:','My patch');if(!requested?.trim())return;engine.stopPerformance?.();const name=uniqueName(cleanName(requested),users),next=Object.assign(Object.create(null),users,{[name]:validatePatch(engine.state)});writeMemories(next);$('#preset').value='user:'+name;$('#preset-note').textContent='Saved in this browser.';status('Patch saved.');});
setupLibrary({studio:'tonto-studio',entries:studioLibrary,getSaved:()=>users,writeSaved:writeMemories,capture:()=>{engine.stopPerformance?.();return validatePatch(engine.state);},validate:validatePatch,convertArp:arpToTonto,routeName:id=>ports[id]?fullName(id):id,userLoadNote:'Loads the saved settings and phrase.',load:entry=>{load(entry.patch,[...new Set([entry.description,entry.play])].filter(Boolean).join(' '),!entry.user&&entry.mode!=='Performance');$('#preset').value=entry.user?'user:'+entry.name:entry.id.startsWith('studio-')?entry.name:entry.id.startsWith('reference-')?'reference:'+entry.id.slice(10):'library:'+entry.id;}});
$('#export-patch').onclick=()=>download(new Blob([JSON.stringify(engine.state,null,2)],{type:'application/json'}),'tonto-patch.json');
$('#import-patch').onchange=safe(async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;if(file.size>16000000)throw new Error('Choose a patch file smaller than 16 MB.');const data=JSON.parse(await file.text());if(!data?.params||typeof data.params!=='object'||Array.isArray(data.params)||!data.routes||typeof data.routes!=='object'||Array.isArray(data.routes))throw new Error('Choose a TONTO or 2600 Studio patch JSON file.');const isArp=Object.keys(data.params).some(k=>k==='v1coarse'||k==='cutoff');load(isArp?arpToTonto(data):validatePatch(data),isArp?'Imported from 2600 Studio.':'Imported patch.',false,file.name);});
$('#arp-preset').onchange=()=>{const name=$('#arp-preset').value;if(name)load(arpToTonto(arpPresets[name]),'2600 / '+name,true,'2600 / '+name);};
const matrix=$('#matrix');matrix.append(document.createElement('span'));for(let col=0;col<16;col++){const label=document.createElement('span');label.className='matrix-col';label.textContent=matrixLabels[col];matrix.append(label);}for(let row=0;row<16;row++){const label=document.createElement('span');label.className='matrix-row';label.textContent=fullName(matrixSources[row]);matrix.append(label);for(let col=0;col<16;col++){const b=document.createElement('button');b.className='matrix-pin';b.dataset.cell=row+':'+col;b.setAttribute('aria-label',`${fullName(matrixSources[row])} to ${matrixLabels[col]}`);b.onclick=()=>{if(engine.state.matrix[b.dataset.cell])delete engine.state.matrix[b.dataset.cell];else engine.state.matrix[b.dataset.cell]=+$('#pin-strength').value;engine.configure();syncMatrix();};matrix.append(b);}}
function syncMatrix(){for(const b of $$('.matrix-pin')){const value=engine.state.matrix[b.dataset.cell]||0;b.setAttribute('aria-pressed',String(!!value));b.dataset.strength=value;b.title=value?'Connected × '+value:'Empty pin';}}
$('#clear-matrix').onclick=()=>{engine.state.matrix={};engine.configure();syncMatrix();status('All matrix pins removed.');};
const joystick=$('#joystick');function syncJoy(){joystick.querySelector('span').style.transform=`translate(${engine.params.joyX*37}px,${-engine.params.joyY*37}px)`;$('#joy-readout').textContent=`X ${(engine.params.joyX*5).toFixed(1)} V / Y ${(engine.params.joyY*5).toFixed(1)} V`;}
function pointJoy(e){const r=joystick.getBoundingClientRect();engine.set('joyX',(e.clientX-r.left-r.width/2)/(r.width*.4));engine.set('joyY',-(e.clientY-r.top-r.height/2)/(r.height*.4));syncJoy();}
joystick.onpointerdown=e=>{joystick.setPointerCapture(e.pointerId);pointJoy(e);};joystick.onpointermove=e=>{if(joystick.hasPointerCapture(e.pointerId))pointJoy(e);};joystick.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home'){engine.set('joyX',0);engine.set('joyY',0);}else{const axis=e.key==='ArrowLeft'||e.key==='ArrowRight'?'joyX':'joyY';engine.set(axis,engine.params[axis]+(['ArrowRight','ArrowUp'].includes(e.key)?.1:-.1));}syncJoy();}};
$('#center-joy').onclick=()=>{engine.set('joyX',0);engine.set('joyY',0);syncJoy();};
async function power(){await engine.start();}
$('#power').onclick=safe(async()=>{if(engine.ctx?.state==='running'){engine.panic();tape.stop();await tape.stopRecord();await engine.ctx.suspend();sync();}else await power();});
$('#panic').onclick=()=>{engine.panic();tape.stop();sync();status('Notes, sequence and feedback cleared.');};
engine.addEventListener('ready',()=>{const update=()=>{const on=engine.ctx.state==='running';$('#power').textContent=on?'Suspend audio':'Start audio';$('#power-lamp').classList.toggle('lit',on);$('#power').setAttribute('aria-pressed',String(on));$('#audio-state').textContent=on?'AUDIO RUNNING':'AUDIO SUSPENDED';if($('#status').textContent.startsWith('Play a key to start audio.'))status('Audio ready. Press / to find controls.');$('#sample-rate').textContent=(engine.ctx.sampleRate/1000)+' kHz';};engine.ctx.onstatechange=update;update();});engine.addEventListener('error',e=>status(e.detail,true));engine.addEventListener('meter',e=>meter=e.detail);engine.addEventListener('control',sync);
engine.addEventListener('transportstate',sequenceUI.sync);
function syncMic(){const live=!!engine.micStream;$('#mic').textContent=micBusy?'Cancel mic':live?'Disable mic':'Enable mic';$('#mic').disabled=false;$('#mic').classList.toggle('active',live);$('#mic').setAttribute('aria-pressed',String(live));$('#mic-note').textContent=live?'MIC OUT live · use headphones':'Microphone off';}
async function devices(){const select=$('#mic-device'),value=select.value;select.replaceChildren(new Option('Default input',''));for(const d of await navigator.mediaDevices.enumerateDevices())if(d.kind==='audioinput'&&d.deviceId!=='default')select.add(new Option(d.label||'Microphone',d.deviceId));select.value=value;}
$('#mic').onclick=safe(async()=>{if(micBusy||engine.micPending){engine.stopMicrophone();micBusy=false;syncMic();status('Microphone request canceled.');return;}if(engine.micStream){engine.stopMicrophone();syncMic();status('Microphone disconnected. Patch cables kept.');return;}micBusy=true;syncMic();try{const connected=await engine.microphone($('#mic-device').value);await devices();if(connected&&engine.micStream)status('Microphone live. Patch MIC OUT to any input.');}finally{micBusy=engine.micPending;syncMic();}});
$('#mic-device').onchange=safe(async()=>{if(engine.micStream||engine.micPending)try{await engine.microphone($('#mic-device').value);}finally{syncMic();}});engine.addEventListener('micended',syncMic);
$('#midi').onclick=safe(async()=>{const n=await engine.midi();status(n?`${n} MIDI input(s) connected.`:'MIDI enabled. Connect a keyboard.');$('#midi').textContent='MIDI enabled';$('#midi').setAttribute('aria-pressed','true');});engine.addEventListener('midistate',e=>$('#midi-status').textContent=e.detail.join(' / ')||'MIDI ENABLED · NO DEVICE');
setupKeyboard({engine,power,safe,sync});
setupTape({engine,tape,status,safe,power});
setupSessions({app:'tonto-studio',engine,tape,status,getPatch:()=>engine.state,validatePatch,loadPatch:p=>load(p,'Restored session.',false,'Opened session')});
const drawMixer=setupMixer(engine,status);
const drawLiveSignal=setupLiveSignal(engine,$('#live-signal'));let lastFrame=0;
function animate(now){requestAnimationFrame(animate);if(now-lastFrame<33)return;lastFrame=now;drawLiveSignal();drawMixer(engine.ctx?.state==='running'?meter.cabinetPeaks:null);drawDesk();$('#mic-meter').value=engine.ctx?.state==='running'?meter.mic:0;sequenceUI.draw(meter);for(const el of $$('[data-band]'))el.value=engine.ctx?.state==='running'?Math.min(1,(meter.bands?.[+el.dataset.band]||0)*4):0;}requestAnimationFrame(animate);

window.addEventListener('beforeunload',e=>{if(tape.takes.length||tape.recording){e.preventDefault();e.returnValue='';}});
fillPresets();load(presets[0].patch,presets[0].note);status('Play a key to start audio. Press / to find rack controls and jacks.');
if(['localhost','127.0.0.1'].includes(location.hostname))window.studio={engine,tape,patchBay,ports,controls};

const performanceUI=setupPerformance({engine,root:$('#performance-memory'),power,safe,status,syncControls:sync,format:fmt,controls,families,midiStorageKey:'tonto-midi-mappings',midiDefaultTarget:'moog.cutoff'});
const history=setupHistory({engine,load,status,mountSelector:'.patch-memory',hint:'Controls, cables, matrix & performance loop'});
if(window.studio)Object.assign(window.studio,{performanceUI,history});


setupRecovery({app:'tonto-studio',engine,tape,getPatch:()=>engine.state,loadPatch:p=>load(p,'Recovered session.',false,'Recovered session'),status});

setupTapeEditing({tape});

setupPerformanceEditor({engine,performanceUI,status,controls});

setupParts({engine,performanceUI,status,controls});
setupTransport({engine,tape,performanceUI,power,safe,status});

setupOutput({engine,power,safe,status});

setupCalibration({engine,tape,status});

setupHardware({app:'tonto-studio',engine,power,safe,status});
setupInterface();
setupMatrixNavigation(matrix);
setupTracing($('#rack'));
setupFinder(patchBay);
const drawDesk=setupDesk({engine,tape,performanceUI});

engine.addEventListener('micstate',syncMic);
