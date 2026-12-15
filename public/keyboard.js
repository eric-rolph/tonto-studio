const row = 'awsedftgyhujkolp;';
const pitches = ['C','C sharp','D','D sharp','E','F','F sharp','G','G sharp','A','A sharp','B'];
const noteName = note => pitches[note%12]+(Math.floor(note/12)-1);
const typing = 'input:not([type=range]):not([type=checkbox]),select,textarea,[contenteditable],dialog';

export function setupKeyboard({engine, power, safe, sync}) {
  const keyboard = document.querySelector('#keyboard');
  const compact = matchMedia('(max-width:560px)');
  const held = new Map(), keys = [];
  let white = 0, current = 60;
  for (let note=48; note<=84; note++) {
    const black = pitches[note%12].includes('sharp');
    const offset = black ? white-.3 : white++;
    const key = document.createElement('button');
    key.className = 'key '+(black?'black':'white');
    key.dataset.note = note;
    key.title = noteName(note).replace(' sharp','♯');
    key.tabIndex = note===current ? 0 : -1;
    key.setAttribute('aria-label',noteName(note));
    key.style.setProperty('--white',offset);
    key.classList.toggle('outer-key',note<60||note>72);
    key.style.left = offset*100/22+'%';
    key.style.width = (black?.6:1)*100/22+'%';
    key.textContent = row[note-60]?.toUpperCase() || (note%12===0?noteName(note):'');
    keyboard.append(key);
    keys.push(key);
  }
  function select(note) {
    keys[current-48].tabIndex = -1;
    current = note;
    keys[note-48].tabIndex = 0;
  }
  function resize() {
    if (compact.matches && (current<60 || current>72)) select(60);
    keyboard.setAttribute('aria-label',compact.matches?'One octave keyboard':'Three octave keyboard');
  }
  compact.addEventListener('change',resize);
  resize();
  engine.addEventListener('notes',()=>{
    const active = new Set([...engine.notes.values()].map(item=>item.note));
    const display = document.querySelector('#held-notes');
    const notes = [...active].sort((a,b)=>a-b).map(n=>noteName(n).replace(' sharp','♯')).join('  ');
    display.textContent = notes;
    display.title = notes;
    for (const key of keys) key.classList.toggle('pressed', active.has(+key.dataset.note));
  });
  const press = safe(async (id, note) => {
    if (held.has(id)) return;
    const token = {note};
    held.set(id, token);
    try {
      await power();
      if (held.get(id)===token) engine.on(token.note,1,id);
    } catch (error) {
      if (held.get(id)===token) held.delete(id);
      throw error;
    }
  });
  function release(id) {
    if (held.delete(id)) engine.off(id);
  }
  keyboard.onpointerdown = e => {
    const key = e.target.closest('.key');
    if (e.button!==0 || !key) return;
    e.preventDefault();
    key.setPointerCapture(e.pointerId);
    select(+key.dataset.note);
    press('pointer-'+e.pointerId,current);
  };
  keyboard.onpointermove = e => {
    const id = 'pointer-'+e.pointerId, token = held.get(id);
    if (!token) return;
    const key = document.elementFromPoint(e.clientX,e.clientY)?.closest('.key');
    if (!key || token.note===+key.dataset.note) return;
    token.note = +key.dataset.note;
    if (engine.notes.has(id)) {
      engine.off(id);
      engine.on(token.note,1,id);
    }
  };
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    keyboard.addEventListener(type, e=>release('pointer-'+e.pointerId));
  }
  function octave(delta) {
    engine.set('octave',Math.round(engine.params.octave)+delta);
    sync();
  }
  document.querySelector('#oct-down').onclick = () => octave(-1);
  document.querySelector('#oct-up').onclick = () => octave(1);
  const keyId = e => 'key-'+(e.code || e.key.toLowerCase());
  window.addEventListener('keydown',e=>{
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        e.target.closest(typing+',#joystick') || document.querySelector('dialog[open]')) return;
    if (e.target.matches('.key')) {
      if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
        e.preventDefault();
        const delta = e.key==='ArrowLeft' ? -1 : 1;
        const note = +e.target.dataset.note+delta;
        if (note >= (compact.matches?60:48) && note <= (compact.matches?72:84)) {
          select(note);
          keys[note-48].focus({preventScroll:true});
        }
        return;
      }
      if (e.key==='Enter' || e.key===' ') {
        e.preventDefault();
        if (!e.repeat) press(keyId(e),+e.target.dataset.note);
        return;
      }
    }
    if (e.repeat) return;
    const key = e.code==='Semicolon' ? ';' : e.key.toLowerCase();
    if (key==='escape') return document.querySelector('#panic').click();
    if (key==='z' || key==='x') return octave(key==='z'?-1:1);
    const offset = row.indexOf(key);
    if (offset<0) return;
    e.preventDefault();
    press(keyId(e),60+offset);
  });
  window.addEventListener('keyup', e=>release(keyId(e)));
  engine.addEventListener('panic',()=>held.clear());
  function releaseAll() {
    engine.dropNotes(id=>held.has(id));
    held.clear();
  }
  window.addEventListener('blur',releaseAll);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) releaseAll();});
}
