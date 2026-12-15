export function setupTapeEditing({tape}){
  const toolbar=document.createElement('div');
  toolbar.className='tape-edit-toolbar';
  toolbar.innerHTML='<label>WAV format <select id="wav-format"><option value="16">16-bit PCM</option><option value="24" selected>24-bit PCM</option><option value="32">32-bit float</option></select></label>'+
    '<label><input id="wav-dither" type="checkbox" checked> Dither PCM exports</label>'+
    '<label>Loop length <select id="tape-loop-bars"><option value="0">Take length</option>'+
    [1,2,4,8,16].map(n=>`<option value="${n}">${n} ${n===1?'bar':'bars'}</option>`).join('')+
    '</select></label><span id="mix-region"></span><output id="tape-export-status"></output>';
  document.querySelector('#takes').before(toolbar);
  const format=toolbar.querySelector('#wav-format'),dither=toolbar.querySelector('#wav-dither');
  const bars=toolbar.querySelector('#tape-loop-bars'),region=toolbar.querySelector('#mix-region');
  format.onchange=()=>{tape.exportFormat=+format.value;tape.dispatchEvent(new Event('edit'));};
  dither.onchange=()=>{tape.dither=dither.checked;tape.dispatchEvent(new Event('edit'));};
  bars.onchange=()=>{tape.loopBars=+bars.value;tape.updatePlayback();};
  function render(){
    format.value=tape.exportFormat;
    dither.checked=tape.dither;
    dither.disabled=tape.exportFormat===32;
    bars.value=tape.loopBars;
    const duration=tape.duration();
    const source=tape.loop&&tape.loopBars?'One loop':'Full mix';
    region.textContent=duration?`${source} (${duration.toFixed(3)} s). Stem exports keep the original audio.`:
      'Trim and fades are reversible. Stem exports keep the original audio.';
  }
  tape.addEventListener('edit',render);
  tape.addEventListener('change',render);
  tape.engine.addEventListener('parameter',e=>{if(e.detail.key==='tempo')render();});
  tape.engine.addEventListener('patchload',render);
  tape.addEventListener('restore',()=>{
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
}
