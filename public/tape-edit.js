export function setupTapeEditing({tape}){
  const $=selector=>document.querySelector(selector);
  $('.tape-heading small').textContent='Stereo mix + dry microphone';
  $('.tape-heading').append($('.session-controls'));
  const header=document.createElement('div');
  header.className='takes-heading';
  header.innerHTML='<h3>Takes</h3><div class="take-slots" aria-hidden="true"></div><span id="trim-help"></span>';
  header.querySelector('h3').after($('#take-count'));
  $('#takes').before(header);
  for(let i=0;i<8;i++)header.querySelector('.take-slots').append(document.createElement('i'));
  const options=$('.tape-controls-main .inline');
  $('#tape-speed').setAttribute('aria-label','Tape speed');
  const speeds=document.createElement('div');
  speeds.className='speed-buttons';
  speeds.append(...options.querySelectorAll('button'));
  const speedRow=document.createElement('div');
  speedRow.className='deck-speed';
  options.before(speedRow);
  speedRow.append($('.speed-label'),speeds);
  const modes=document.createElement('div');
  modes.className='deck-modes';
  modes.append($('#loop').parentElement,$('#reverse').parentElement);
  options.before(modes);
  const report=document.createElement('p');
  report.id='tape-notice';
  report.setAttribute('role','status');
  $('.transport').after(report);
  for(const key of ['saturation','wow','flutter']){
    const field=$('#'+key),readout=document.createElement('output');
    field.setAttribute('aria-label',field.parentElement.textContent.trim());
    field.parentElement.append(readout);
    const refresh=()=>{
      readout.value=(+field.value*100).toFixed(key==='saturation'?0:2)+'%';
      field.setAttribute('aria-valuetext',readout.value);
    };
    field.addEventListener('input',refresh);
    tape.addEventListener('restore',refresh);
    refresh();
  }
  const toolbar=document.createElement('div');
  toolbar.className='tape-edit-toolbar';
  toolbar.innerHTML='<label>WAV format <select id="wav-format"><option value="16">16-bit PCM</option><option value="24" selected>24-bit PCM</option><option value="32">32-bit float</option></select></label>'+
    '<label><input id="wav-dither" type="checkbox" checked> Dither PCM exports</label>'+
    '<label>Loop length <select id="tape-loop-bars"><option value="0">Take length</option>'+
    [1,2,4,8,16].map(n=>`<option value="${n}">${n} ${n===1?'bar':'bars'}</option>`).join('')+
    '</select></label><span id="mix-region"></span><output id="tape-export-status"></output>';
  $('#takes').after(toolbar);
  toolbar.append($('#export-mix'),toolbar.querySelector('#tape-export-status'));
  toolbar.after($('.recovery-controls'));
  $('#loop').parentElement.after($('#tape-loop-bars').parentElement);
  const format=toolbar.querySelector('#wav-format'),dither=toolbar.querySelector('#wav-dither');
  const bars=$('#tape-loop-bars'),region=toolbar.querySelector('#mix-region');
  format.onchange=()=>{tape.exportFormat=+format.value;tape.dispatchEvent(new Event('edit'));};
  dither.onchange=()=>{tape.dither=dither.checked;tape.dispatchEvent(new Event('edit'));};
  bars.onchange=()=>{tape.loopBars=+bars.value;tape.updatePlayback();};
  function render(){
    format.value=tape.exportFormat;
    dither.checked=tape.dither;
    dither.disabled=tape.exportFormat===32;
    bars.value=tape.loopBars;
    const count=tape.takes.length;
    $('#take-count').textContent=count+' / 8';
    header.querySelectorAll('i').forEach((slot,i)=>{
      slot.classList.toggle('filled',i<count);
      slot.classList.toggle('recording',tape.recording&&i===count);
    });
    $('#trim-help').textContent=count?'Drag the handles or trim by 1 ms with arrow keys.':'Up to 3 minutes per take';
    const duration=tape.duration();
    const source=tape.loop&&tape.loopBars?'One loop':'Full mix';
    region.textContent=duration?`${source} (${duration.toFixed(3)} s)`:count?'All takes muted':'No active takes';
    if(tape.loopBars&&!tape.loop)region.textContent+=' · Turn on Loop to use the bar length.';
  }
  tape.addEventListener('edit',render);
  tape.addEventListener('change',render);
  tape.engine.addEventListener('parameter',e=>{if(e.detail.key==='tempo')render();});
  tape.engine.addEventListener('patchload',render);
  tape.addEventListener('restore',()=>{
    $('#tape-notice').textContent='';
    $('#tape-export-status').textContent='';
    for(const key of ['saturation','wow','flutter','loop','reverse']){
      const el=document.getElementById(key);
      if(el.type==='checkbox')el.checked=tape[key];else el.value=tape[key];
    }
    const speed=document.getElementById('tape-speed');
    speed.value=Math.log2(tape.speed);
    speed.dispatchEvent(new Event('input'));
    render();
  });
  render();
}

export function attachTakeEditor(take,card,onEdit){
  const duration=take.wet.duration,frame=1/take.wet.sampleRate;
  take.trimStart??=0;
  take.trimEnd??=duration;
  take.fadeIn??=0;
  take.fadeOut??=0;
  const panel=document.createElement('details'),summary=document.createElement('summary');
  panel.className='take-edit';
  summary.textContent='Trim, fades & name';
  const fields=document.createElement('div');
  fields.className='take-edit-fields';
  const inputs={};
  for(const [key,label,min,max] of [
    ['name','Take name'],['trimStart','Trim in (s)',0,duration],['trimEnd','Trim out (s)',0,duration],
    ['fadeIn','Fade in (s)',0,30],['fadeOut','Fade out (s)',0,30]
  ]){
    const l=document.createElement('label'),input=document.createElement('input');
    inputs[key]=input;
    l.textContent=label;
    input.dataset.label=label;
    input.type=key==='name'?'text':'number';
    input.value=take[key];
    if(key==='name')input.maxLength=120;
    else Object.assign(input,{min,max,step:.001});
    input.onchange=()=>{
      if(key==='name')take.name=input.value.trim().slice(0,120)||'Take';
      else if(Number.isFinite(input.valueAsNumber)){
        take[key]=Math.max(min,Math.min(max,input.valueAsNumber));
        if(key==='trimStart')take.trimStart=Math.max(0,Math.min(take.trimStart,take.trimEnd-frame));
        if(key==='trimEnd')take.trimEnd=Math.min(duration,Math.max(take.trimEnd,take.trimStart+frame));
      }
      input.value=take[key];
      onEdit();
    };
    input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
    l.append(input);
    fields.append(l);
  }
  const reset=document.createElement('button');
  reset.textContent='Reset trim & fades';
  reset.onclick=()=>{
    Object.assign(take,{trimStart:0,trimEnd:duration,fadeIn:0,fadeOut:0});
    for(const key of Object.keys(inputs))inputs[key].value=take[key];
    onEdit();
  };
  fields.append(reset);
  panel.append(summary,fields);
  card.append(panel);
  return attachTrimHandles(card,take,inputs,onEdit);
}

function attachTrimHandles(card,take,fields,onEdit){
  const timeline=card.querySelector('.trim-track'),duration=take.wet.duration;
  const frame=1/take.wet.sampleRate;
  const handles=[];
  for(const [key,name] of [['trimStart','Trim start'],['trimEnd','Trim end']]){
    const start=key==='trimStart',handle=document.createElement('button');
    handle.className='trim-handle '+(start?'trim-in':'trim-out');
    handle.type='button';
    handle.dataset.label=name;
    handle.setAttribute('role','slider');
    handle.setAttribute('aria-orientation','horizontal');
    handle.setAttribute('aria-describedby','trim-help');
    handle.title=name+'. Drag or use arrows. Shift moves 10 ms. Home and End jump to limits.';
    const min=()=>start?0:Math.min(duration,take.trimStart+frame);
    const max=()=>start?Math.max(0,take.trimEnd-frame):duration;
    const move=value=>{
      take[key]=Math.max(min(),Math.min(max(),value));
      fields[key].value=take[key];
      onEdit();
    };
    let drag;
    handle.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary)return;
      handle.setPointerCapture(e.pointerId);
      drag={x:e.clientX,at:take[key],scale:duration/timeline.getBoundingClientRect().width};
    };
    handle.onpointermove=e=>{
      if(!drag||!handle.hasPointerCapture(e.pointerId))return;
      const seconds=drag.at+(e.clientX-drag.x)*drag.scale;
      move(Math.round(seconds*take.wet.sampleRate)/take.wet.sampleRate);
    };
    handle.onlostpointercapture=()=>{drag=null;};
    handle.onkeydown=e=>{
      const step=e.shiftKey ? .01 : .001;
      const destinations={ArrowRight:take[key]+step,ArrowUp:take[key]+step,
        ArrowLeft:take[key]-step,ArrowDown:take[key]-step,Home:min(),End:max(),
        PageUp:take[key]+.1,PageDown:take[key]-.1};
      if(!Object.hasOwn(destinations,e.key))return;
      e.preventDefault();
      e.stopPropagation();
      move(+destinations[e.key].toFixed(9));
    };
    handles.push(()=>{
      handle.style.left=(100*take[key]/duration)+'%';
      handle.setAttribute('aria-valuemin',min());
      handle.setAttribute('aria-valuemax',max());
      handle.setAttribute('aria-valuenow',take[key]);
      handle.setAttribute('aria-valuetext',take[key].toFixed(4)+' seconds');
    });
    timeline.append(handle);
  }
  return ()=>{
    for(const refresh of handles)refresh();
    card.querySelector('.trim-from').textContent='In '+take.trimStart.toFixed(3);
    card.querySelector('.trim-to').textContent='Out '+take.trimEnd.toFixed(3);
    card.querySelector('.trim-duration').textContent=(take.trimEnd-take.trimStart).toFixed(3)+' s';
  };
}
