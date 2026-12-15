// The patch grid is one stop in the tab order. Arrow keys keep both axis
// labels in view, even on screens too narrow for all sixteen destinations.
export function setupMatrixNavigation(matrix) {
  const pins = [...matrix.querySelectorAll('.matrix-pin')];
  const rows = [...matrix.querySelectorAll('.matrix-row')];
  const cols = [...matrix.querySelectorAll('.matrix-col')];
  for (const label of rows) {
    label.title=label.textContent;
    label.textContent=label.title.replace('EMS VCS3 · ','').replace('Master console · ','Bus · ').replace(' · Audio out',' out');
  }
  const hint = document.createElement('output');
  hint.id = 'matrix-point';
  matrix.parentElement.before(hint);
  const idle = 'Choose a pin · Arrow keys to move · Space to toggle';
  hint.textContent = idle;
  let current = pins[0], highlighted;
  pins.forEach(pin=>pin.tabIndex=pin===current?0:-1);
  function mark(pin) {
    if (pin===highlighted) return;
    highlighted=pin;
    const [row,col]=pin ? pin.dataset.cell.split(':').map(Number) : [-1,-1];
    rows.forEach((el,i)=>el.classList.toggle('axis',i===row));
    cols.forEach((el,i)=>el.classList.toggle('axis',i===col));
    pins.forEach((el,i)=>el.classList.toggle('axis',Math.floor(i/cols.length)===row||i%cols.length===col));
    hint.textContent=pin ? rows[row].title+' → '+cols[col].textContent : idle;
  }
  matrix.addEventListener('focusin',({target})=>{
    if (!target.matches('.matrix-pin')) return;
    current.tabIndex=-1;
    current=target;
    current.tabIndex=0;
    mark(current);
    const viewport=matrix.parentElement;
    const left=current.getBoundingClientRect().left-rows[0].getBoundingClientRect().right;
    if (left<0) viewport.scrollLeft+=left-4;
  });
  matrix.addEventListener('focusout',()=>mark(null));
  matrix.addEventListener('pointerover',({target})=>{if (target.matches('.matrix-pin')) mark(target);});
  matrix.addEventListener('pointerleave',()=>mark(matrix.contains(document.activeElement)?current:null));
  matrix.addEventListener('keydown',event=>{
    const [row,col]=current.dataset.cell.split(':').map(Number);
    const step={
      ArrowLeft:[row,col-1], ArrowRight:[row,col+1],
      ArrowUp:[row-1,col], ArrowDown:[row+1,col],
      Home:[row,0], End:[row,cols.length-1]
    }[event.key];
    if (!Array.isArray(step) || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    if (cols[step[1]] && rows[step[0]]) pins[step[0]*cols.length+step[1]].focus();
  });
}

// The signal paths are redrawn whenever a connection or cabinet size changes.
// Use delegated events so hovering a plug never changes a patch.
export function setupTracing(rack) {
  const bar=document.querySelector('.monitor-bar');
  const path=document.createElement('div');
  path.className='traced-path';
  bar.prepend(path);
  const wires=document.querySelector('#cables');
  function highlight(jack) {
    const id=jack?.dataset.jack;
    const active=[];
    for (const wire of wires.querySelectorAll('.cable')) {
      const match=id===wire.dataset.source || id===wire.dataset.dest;
      wire.classList.toggle('traced',match);
      if (match) active.push(wire);
    }
    const ends=new Set(active.flatMap(wire=>[wire.dataset.source,wire.dataset.dest]));
    for (const plug of rack.querySelectorAll('.jack.connected, .jack.traced')) {
      plug.classList.toggle('traced',ends.has(plug.dataset.jack));
    }
    wires.classList.toggle('tracing',active.length>0);
    path.textContent=active.map(wire=>wire.getAttribute('aria-label')).join('  /  ');
  }
  function trace(event) {
    const jack=event.target.closest('.jack.connected');
    if (jack && !rack.querySelector('.jack.selected')) highlight(jack);
  }
  function clear(event) {
    if (event.target.closest('.jack')) highlight(null);
  }
  rack.addEventListener('pointerover',trace);
  rack.addEventListener('pointerout',clear);
  rack.addEventListener('focusin',trace);
  rack.addEventListener('focusout',clear);
  rack.addEventListener('pointerdown',clear);
  new MutationObserver(()=>{if (path.textContent) highlight(null);}).observe(wires,{childList:true});
}
