import {cabinetIds} from './parts.js';
import {defaults} from './model.js';

const $ = selector => document.querySelector(selector);
const channels = [...cabinetIds, 'fx'];
const labels = {moog:'Moog', buchla:'Buchla', arp:'ARP', ems:'EMS', euro:'Eurorack', fx:'Spectral'};
const db = gain => gain > 0 ? (20 * Math.log10(gain)).toFixed(1) : '−∞';

export function setupMixer(engine, status) {
  const mute = new Set(), solo = new Set();
  const clear = $('#reset-mix');
  const strips = channels.map(id => {
    const strip = document.createElement('div');
    strip.className = 'strip';
    strip.dataset.channel = id;
    const name = labels[id];
    strip.innerHTML = `<a href="#cab-${id}" title="Go to ${name}">${name}</a>
      <div class="fader-slot">
        <div class="fader-scale" aria-hidden="true"><span>0</span><span>−6</span><span>−12</span><span>∞</span></div>
        <input aria-label="${name} level" aria-orientation="vertical" type="range" min="0" max="1" step=".001" data-mix="${id}.level">
        <div class="peak" aria-hidden="true"><i></i></div>
      </div>
      <output aria-live="off" title="Fader gain in dB"></output>
      <input aria-label="${name} pan" type="range" min="-1" max="1" step=".01" data-mix="${id}.pan">
      <div class="listen">
        <button aria-label="Mute ${name}" title="Mute ${name}" aria-pressed="false">M</button>
        <button aria-label="Solo ${name}" title="Solo ${name}" aria-pressed="false">S</button>
      </div>`;
    $('.strips').append(strip);
    const [level, pan] = strip.querySelectorAll('input');
    const [m, s] = strip.querySelectorAll('button');
    const readout = strip.querySelector('output');
    for (const input of [level,pan]) {
      const key = input.dataset.mix;
      input.oninput = () => engine.set(key, input.valueAsNumber);
      input.ondblclick = () => engine.set(key, defaults[key]);
    }
    m.onclick = () => toggle(mute, id);
    s.onclick = () => toggle(solo, id);
    function sync() {
      const gain = engine.params[id+'.level'], pos = engine.params[id+'.pan'];
      level.value = gain;
      readout.textContent = db(gain)+' dB';
      level.title = name+' · '+readout.textContent;
      level.setAttribute('aria-valuetext', gain ? readout.textContent : 'Off');
      pan.value = pos;
      const side = pos ? Math.round(Math.abs(pos)*100)+'% '+(pos < 0 ? 'left' : 'right') : 'Center';
      pan.title = name+' pan · '+side;
      strip.dataset.pan = side;
      pan.setAttribute('aria-valuetext', side);
    }
    return {strip,id,m,s,sync,peak:strip.querySelector('.peak i'),last:0};
  });
  const meterSize=new ResizeObserver(entries=>{
    for(const {target,contentRect} of entries) target.style.setProperty('--meter-height',contentRect.height+'px');
  });
  strips.forEach(({peak})=>meterSize.observe(peak.parentElement));
  function toggle(set, id) {
    if (set.has(id)) set.delete(id);
    else {
      set.add(id);
      (set === mute ? solo : mute).delete(id);
    }
    apply();
  }
  function apply() {
    const muted = channels.filter(id => mute.has(id) || (solo.size && !solo.has(id)));
    engine.setMonitorMix(muted);
    clear.disabled = !mute.size && !solo.size;
    for (const {id,strip,m,s} of strips) {
      m.setAttribute('aria-pressed', mute.has(id));
      s.setAttribute('aria-pressed', solo.has(id));
      strip.classList.toggle('silenced', muted.includes(id));
    }
    status(clear.disabled ? 'All mixer channels restored.' :
      'Mixer changes affect playback and new tape takes. Patch cables stay live.');
  }
  function reset() {
    mute.clear();
    solo.clear();
    apply();
  }
  clear.onclick = reset;
  function sync() {
    for (const strip of strips) strip.sync();
    $('#master-db').textContent = db(engine.params.master)+' dB';
    $('#master').setAttribute('aria-valuetext', $('#master-db').textContent);
  }
  engine.addEventListener('patchload', () => {
    if (!engine.history?.applying && !clear.disabled) reset();
    sync();
  });
  engine.addEventListener('parameter', ({detail:{key}}) => {
    if (key==='master' || key.endsWith('.level') || key.endsWith('.pan')) sync();
  });
  sync();
  return peaks => {
    for (const strip of strips) {
      // Logarithmic scale, from -60 dBFS to full scale, with a slower release.
      const signal = peaks?.[strip.id] || 0;
      const value = Math.min(100, Math.max(0, Math.round(100 + 100/3*Math.log10(signal)), strip.last-4));
      if (value !== strip.last) strip.peak.style.height = value+'%';
      strip.last = value;
    }
  };
}

export function setupDesk({engine,tape,performanceUI}) {
  const select = $('#preset');
  $('.patch-heading').append($('.patch-history'));
  for (const [selector, delta] of [['#prev-patch', -1], ['#next-patch', 1]]) {
    $(selector).onclick = () => {
      const available = [...select.options].filter(o => !o.disabled);
      const index = available.indexOf(select.selectedOptions[0]);
      const offset = index === -1 && delta === -1 ? 0 : index;
      select.value = available[(offset+delta+available.length)%available.length].value;
      select.dispatchEvent(new Event('change', {bubbles:true}));
    };
  }
  // Pointer selection should return letter keys to the instrument.
  let pointerSelection = false;
  select.addEventListener('pointerdown', () => {pointerSelection=true;});
  select.addEventListener('keydown', () => {pointerSelection=false;});
  select.addEventListener('change', () => {if (pointerSelection) select.blur(); pointerSelection=false;});
  const play = $('#desk-play'), stop = $('#desk-stop'), record = $('#desk-record');
  const keys = $('#dock-keys'), monitorKeys = $('#monitor-keys');
  monitorKeys.onclick = () => keys.click();
  keys.addEventListener('click', () => monitorKeys.setAttribute('aria-pressed',keys.getAttribute('aria-pressed')));
  $('#monitor-stop').onclick = () => stop.click();
  const position = $('#desk-position'), tempo = $('#desk-tempo');
  play.onclick = () => $('#transport-play').click();
  stop.onclick = () => {
    performanceUI.stop();
    $('#transport-stop').click();
    tape.stopRecord();
  };
  record.onclick = () => $('#record').click();
  function tapeState() {
    const label = tape.recording ? 'Finish tape take' : 'Record to tape';
    record.setAttribute('aria-pressed', tape.recording);
    record.setAttribute('aria-label', label);
    record.title = label;
  }
  tape.addEventListener('change', tapeState);
  const syncTempo = () => {tempo.value = Math.round(engine.params.tempo*10)/10;};
  tempo.onchange = () => {
    if (Number.isFinite(tempo.valueAsNumber)) engine.set('tempo', tempo.valueAsNumber);
    syncTempo();
  };
  engine.addEventListener('parameter', e => {if (e.detail.key==='tempo') syncTempo();});
  engine.addEventListener('patchload', syncTempo);
  syncTempo();
  window.addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
        e.target.closest('button,input,select,textarea,a,summary,[contenteditable],dialog') ||
        document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (!e.repeat) (engine.transport.running || engine.transport.starting || performanceUI.mode || tape.playing || tape.recording ? stop : play).click();
  });
  return () => {
    const {running, beat} = engine.transport;
    if (play.disabled !== $('#transport-play').disabled) play.disabled = $('#transport-play').disabled;
    if ((play.getAttribute('aria-pressed')==='true') !== running) play.setAttribute('aria-pressed', running);
    const external = running && !!$('#clock-input').value;
    const locked = external || engine.performanceTempo!=null;
    if (tempo.disabled !== locked) tempo.disabled = locked;
    if (external) syncTempo();
    const text = tape.recording ? $('#tape-time').textContent :
      `${String(1+Math.floor(beat/4)).padStart(3,'0')}.${1+Math.floor(beat%4)}.${1+Math.floor(beat*4%4)}`;
    if (position.textContent !== text) position.textContent = text;
  };
}
