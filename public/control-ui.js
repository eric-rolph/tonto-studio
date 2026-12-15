import {controls, defaults, families} from './model.js';

const position = (v,c) => c.log ? Math.log(v/c.min)/Math.log(c.max/c.min) : (v-c.min)/(c.max-c.min);
const fromPosition = (t,c) => c.log ? c.min*(c.max/c.min)**t : c.min+(c.max-c.min)*t;
const precision = n => +n.toFixed(6);

export function setupControls(engine, format) {
  const bindings = new Map();
  const editor = document.createElement('dialog');
  editor.id = 'value-editor';
  editor.setAttribute('aria-labelledby','value-heading');
  editor.innerHTML = `<form>
    <h2 id="value-heading"></h2>
    <label><input type="number" id="exact-value" step="any" required><span></span></label>
    <p id="value-bounds"></p>
    <div class="inline"><button type="button">Cancel</button><button type="submit" class="primary">Apply</button></div>
  </form>`;
  document.body.append(editor);
  const field = editor.querySelector('input');
  editor.querySelector('button').onclick = () => editor.close();
  function edit(id) {
    const c = controls[id], factor = c.unit ? 1 : 100;
    const title = families[id.split('.')[0]].name+' · '+c.label;
    editor.querySelector('h2').textContent = title;
    editor.querySelector('span').textContent = c.unit || '%';
    field.setAttribute('aria-label',title+' in '+(c.unit || 'percent'));
    field.min = precision(c.min*factor);
    field.max = precision(c.max*factor);
    field.value = precision(engine.params[id]*factor);
    editor.querySelector('p').textContent = `Range ${field.min} to ${field.max} · Default ${format(defaults[id],c)}`;
    editor.querySelector('form').onsubmit = e => {
      e.preventDefault();
      engine.history?.flush();
      engine.set(id,field.valueAsNumber/factor);
      engine.history?.flush();
      editor.close();
    };
    editor.showModal();
    field.select();
  }
  for (const el of document.querySelectorAll('[data-param]')) {
    const id = el.dataset.param, c = controls[id];
    const out = el.parentElement.querySelector('[data-value]');
    const dial = el.parentElement.querySelector('.dial');
    const reset = () => engine.set(id,defaults[id]);
    bindings.set(id, () => {
      const v = engine.params[id];
      if (el.type==='checkbox') el.checked = v>.5;
      else el.value = c.log ? position(v,c) : v;
      if (out) {
        const label = format(v,c);
        out.textContent = label;
        el.setAttribute('aria-valuetext',label);
        dial.style.setProperty('--turn',(-135+270*position(v,c))+'deg');
      }
    });
    el.oninput = () => {
      const raw = el.type==='checkbox' ? Number(el.checked) : +el.value;
      engine.set(id,c.log ? fromPosition(raw,c) : raw);
    };
    if (el.type!=='range') continue;
    el.ondblclick = reset;
    if (!dial) continue;
    out.onclick = () => edit(id);
    dial.ondblclick = reset;
    let drag;
    dial.onpointerdown = e => {
      if (e.button!==0 || drag) return;
      e.preventDefault();
      engine.history?.flush();
      drag = {y:e.clientY, t:position(engine.params[id],c), pointer:e.pointerId};
      dial.setPointerCapture(e.pointerId);
    };
    dial.onpointermove = e => {
      if (!drag || e.pointerId!==drag.pointer) return;
      drag.t = Math.max(0,Math.min(1,drag.t+(drag.y-e.clientY)/(e.shiftKey ? 1800 : 180)));
      drag.y = e.clientY;
      engine.set(id,fromPosition(drag.t,c));
    };
    dial.onlostpointercapture = e => {
      if (drag?.pointer===e.pointerId) {
        drag = null;
        engine.history?.flush();
      }
    };
  }
  // One control movement should never rebuild an entire rack or the EMS matrix.
  engine.addEventListener('parameter', e => bindings.get(e.detail.key)?.());
  return () => { for (const update of bindings.values()) update(); };
}
