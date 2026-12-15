import {controls, ports, families} from './model.js';

// Index stable DOM targets once. A loose cable narrows results to the other end.
export function setupFinder(patchBay) {
  const dialog = document.createElement('dialog');
  dialog.id = 'finder';
  dialog.setAttribute('aria-labelledby', 'finder-heading');
  dialog.innerHTML = `<button id="finder-close">Close</button>
    <h2 id="finder-heading">Find in studio</h2>
    <input id="finder-search" type="search" role="combobox" autocomplete="off"
      aria-label="Search studio" aria-expanded="true" aria-controls="finder-results"
      aria-autocomplete="list" placeholder="Try Moog cutoff, ARP pulse or tape">
    <p id="finder-count" role="status"></p>
    <div id="finder-results" role="listbox" aria-label="Matches"></div>`;
  document.body.append(dialog);
  const query = dialog.querySelector('input'), list = dialog.querySelector('#finder-results');
  const count = dialog.querySelector('#finder-count');
  const entries = [];
  const tokens = text => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  function add(target, name, detail, alias='') {
    const keywords = tokens([name, detail, alias].join(' ')).join(' ');
    entries.push({target,name,detail,keywords});
  }
  for (const link of document.querySelectorAll('.rack-links a[href^="#"]')) {
    const target = document.querySelector(link.hash);
    if (target) add(target, link.textContent, 'Section', target.querySelector('h2,summary')?.textContent);
  }
  for (const [id,name] of Object.entries({
    mixer:'Cabinet mixer', keyboard:'Keyboard', 'live-signal':'Live signal',
    'calibration-panel':'Calibration', 'output-routing':'Output routing',
    'midi-learn-panel':'MIDI controller mappings', 'recovery-status':'Session recovery',
    'save-session':'Save session', 'open-session-button':'Open session', 'export-mix':'Export mix WAV',
    'instrument-parts':'MIDI channels and clips', matrix:'Pin matrix', joystick:'Joystick'
  })) {
    const target = document.getElementById(id);
    if (target) add(target,name,'Studio');
  }
  for (const target of document.querySelectorAll('[data-param]')) {
    const id = target.dataset.param;
    const module = target.closest('.module')?.querySelector('h3').textContent || 'Cabinet';
    add(target, controls[id].label, families[id.split('.')[0]].name+' · '+module, id+' control');
  }
  for (const target of patchBay.jacks) {
    const id = target.dataset.jack, p = ports[id];
    add(target, p.name, `${families[p.family].name} · ${p.kind} ${p.direction}`, id+' jack');
  }
  let matches=[], index=0;
  function highlight(next) {
    if (!matches.length) return;
    list.children[index]?.setAttribute('aria-selected','false');
    index = (next+matches.length)%matches.length;
    const item = list.children[index];
    item.setAttribute('aria-selected','true');
    query.setAttribute('aria-activedescendant',item.id);
    item.scrollIntoView({block:'nearest'});
  }
  function jump(item) {
    if (!item) return;
    dialog.close();
    const el = item.target;
    for (let parent=el;parent;parent=parent.parentElement) {
      if (parent.tagName==='DETAILS') parent.open=true;
    }
    if (el.tabIndex<0) el.tabIndex=-1;
    el.scrollIntoView({block:el.offsetHeight>innerHeight/2?'start':'center',behavior:'instant'});
    el.focus({preventScroll:true});
    if (patchBay.compatible(el)) patchBay.connect(el);
    el.classList.add('found');
    setTimeout(()=>el.classList.remove('found'), 1600);
  }
  function render() {
    const words = tokens(query.value);
    const isPatching = !!patchBay.pending;
    matches = entries.filter(item => (!isPatching || patchBay.compatible(item.target)) &&
      words.every(word => item.keywords.includes(word)));
    list.replaceChildren();
    query.removeAttribute('aria-activedescendant');
    index = 0;
    count.textContent = matches.length
      ? `${matches.length} ${matches.length===1?'match':'matches'} · ↑ ↓ to choose · Enter to ${isPatching?'connect':'jump'}`
      : 'No matches. Try fewer words or another cabinet.';
    const fragment = document.createDocumentFragment();
    matches.forEach((item,i) => {
      const option = document.createElement('div'), detail = document.createElement('span');
      option.id='found-'+i;
      option.setAttribute('role','option');
      option.textContent=item.name;
      detail.textContent=item.detail;
      option.append(detail);
      option.onclick=()=>jump(item);
      fragment.append(option);
    });
    list.append(fragment);
    list.scrollTop=0;
    highlight(0);
  }
  function open() {
    if (document.querySelector('dialog[open]')) return;
    const jack = patchBay.pending?.jack;
    dialog.querySelector('h2').textContent = jack
      ? 'Connect '+jack.getAttribute('aria-label') : 'Find in studio';
    query.value='';
    dialog.showModal();
    render();
    query.focus();
  }
  query.oninput=render;
  query.onkeydown=e=>{
    if (e.key==='Enter') { e.preventDefault(); jump(matches[index]); }
    if (e.key==='ArrowDown' || e.key==='ArrowUp') {
      e.preventDefault();
      highlight(index + (e.key==='ArrowDown' ? 1 : -1));
    }
  };
  dialog.querySelector('#finder-close').onclick=()=>dialog.close();
  document.querySelector('#finder-open').onclick=open;
  window.addEventListener('keydown', e => {
    if (e.key!=='/' || e.metaKey || e.ctrlKey || e.altKey || e.repeat ||
        e.target.closest('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable],dialog')) return;
    e.preventDefault();
    open();
  });
}
