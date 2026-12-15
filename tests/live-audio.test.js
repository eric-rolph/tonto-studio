import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine} from '../public/engine.js';
import {ModularCore} from '../public/dsp.js';
import {freshPatch} from '../public/model.js';
import {PartClocks,partDefaults} from '../public/parts.js';
import {PerformanceRuntime} from '../public/performance-runtime.js';

const rate=48000;

test('monitor cuts ramp down stereo and quad while preserving patch audio, mic and fader meters',()=>{
 const core=new ModularCore(rate),patch=freshPatch();
 patch.params['moog.rear']=.5;
 core.configure(patch);core.on(60);
 for(let i=0;i<2400;i++)core.tick();
 core.setMonitorMix(['moog']);
 // A hard cut would immediately zero every sample.
 let during=0;
 for(let i=0;i<100;i++)during+=Math.abs(core.tick()[0]);
 assert.ok(during>0);
 for(let i=0;i<150;i++)core.tick();
 core.takeCabinetPeaks();
 let bus=0;
 for(let i=0;i<1024;i++){
  const v=core.tick(.05);
  for(const k of [0,1,3,4,5,6])assert.equal(Math.abs(v[k]),0);
  assert.ok(v[2]>.05);
  bus+=Math.abs(core.previous['bridge.mix']);
 }
 assert.ok(bus>0);
 const peaks=core.takeCabinetPeaks();
 assert.ok(peaks.moog>.01);assert.equal(peaks.buchla,0);
 assert.equal(core.takeCabinetPeaks().moog,0);
 core.setMonitorMix([]);
 for(let i=0;i<250;i++)core.tick();
 assert.ok(core.last[0]&&core.last[3]&&core.last[5]);
});

test('muting a source cabinet leaves a downstream cabinet audible through its patch cable',()=>{
 const patch=freshPatch(),core=new ModularCore(rate);
 patch.params['fx.level']=.7;patch.params['fx.monitor']=1;
 patch.routes['fx.audio']='moog.out';
 core.configure(patch);core.setMonitorMix(['moog']);core.on(60);
 let energy=0;
 for(let i=0;i<2400;i++){
  const sample=core.tick()[0];
  const expected=Math.tanh(core.previous['fx.out']*.7*Math.SQRT1_2);
  assert.ok(Math.abs(sample-expected)<1e-6);
  energy+=sample*sample;
 }
 assert.ok(energy>.1);
});

test('loading an empty patch cannot leak the default voice, even at the very first note',()=>{
 const core=new ModularCore(rate),patch=freshPatch();
 patch.params['moog.level']=0;core.configure(patch);core.on(60);
 for(let i=0;i<1200;i++)assert.equal(Math.abs(core.tick()[0]),0);
});

test('monitor cuts survive panic independently of saved patches, and reset on successful patch load',()=>{
 const engine=new Engine(),original=structuredClone(engine.state);
 engine.setMonitorMix(['moog','bogus','moog','fx']);
 assert.deepEqual(engine.state,original);
 engine.panic();assert.deepEqual([...engine.monitorMuted],['moog','fx']);
 engine.on(60);assert.throws(()=>engine.load(null));
 assert.equal(engine.notes.size,1);assert.equal(engine.monitorMuted.size,2);
 engine.load(original);assert.equal(engine.monitorMuted.size,0);
});

test('repatching while playing keeps the shared ARP duophonic voice held',()=>{
 const core=new ModularCore(rate),patch=freshPatch();
 patch.params['arp.level']=.55;patch.params['arp.duo']=1;
 const runtime=new PerformanceRuntime(rate,{
  voice:n=>n?core.on(n.note,n.velocity,n.retrigger,n.lower,n.upper):core.off(),
  partVoice:(id,n)=>core.partOn(id,n),parameter:()=>{}
 });
 const configure=()=>{core.configure(patch);runtime.configure(patch);};
 configure();runtime.message({type:'on',note:67,velocity:.8,lower:60,upper:67});
 patch.routes['arp.filter2']='arp.v2saw';configure();
 assert.equal(core.arp.gate,true);assert.equal(core.arp.lowerNote,60);
 patch.parts.arp.enabled=true;configure();assert.equal(core.arp.gate,false);
 patch.parts.arp.enabled=false;configure();assert.equal(core.arp.gate,true);
 assert.equal(core.arp.upperNote,67);
 runtime.message({type:'off'});assert.equal(core.arp.gate,false);
});

test('editing a cable does not retrigger a clip, and unmuting resumes a held note in the same cycle',()=>{
 const parts=partDefaults(),events=[];
 parts.buchla.enabled=true;
 parts.buchla.clips[0].performance.notes=[{at:0,length:3,note:71,velocity:.7}];
 const clocks=new PartClocks(rate,(id,n)=>events.push([id,n?.note]),()=>{});
 clocks.configure(parts);clocks.tick(1);assert.deepEqual(events.at(-1),['buchla',71]);
 events.length=0;clocks.configure(structuredClone(parts));clocks.tick(1.2);assert.deepEqual(events,[]);
 clocks.parts.buchla.mute=true;clocks.tick(1.5);assert.deepEqual(events.at(-1),['buchla',undefined]);
 clocks.parts.buchla.mute=false;clocks.tick(2);assert.deepEqual(events.at(-1),['buchla',71]);
 clocks.tick(3);assert.deepEqual(events.at(-1),['buchla',undefined]);
});

test('MIDI device IDs sharing a prefix cannot steal sustain, interrupt notes or leave pitch bent',()=>{
 const e=new Engine(),a={id:'keys'},b={id:'keys-0'};
 e.midiAccess={inputs:new Map([[a.id,a],[b.id,b]])};e.bindMidi();
 a.onmidimessage({data:[176,64,127]});b.onmidimessage({data:[144,60,127]});
 b.onmidimessage({data:[128,60,0]});assert.equal(e.notes.size,0);
 b.onmidimessage({data:[144,67,127]});b.onmidimessage({data:[224,127,127]});
 e.midiAccess.inputs.delete(a.id);e.bindMidi();
 assert.equal(e.notes.size,1);assert.ok(e.params.bend>1.9);
 const next={id:b.id};e.midiAccess.inputs.set(next.id,next);e.bindMidi();
 assert.equal(b.onmidimessage,null);assert.equal(e.notes.size,0);assert.equal(e.params.bend,0);
 next.onmidimessage({data:[224,0,0]});e.panic();assert.equal(e.params.bend,0);
 next.onmidimessage({data:[224,0,0]});e.set('bend',1);
 e.setMidiFilter({channel:5});assert.equal(e.params.bend,1);
});

test('sustain release emits a single final voice update, leaving other parts alone',()=>{
 const e=new Engine(),messages=[];
 e.send=(type,data)=>messages.push({type,...data});
 e.state.parts.arp.enabled=true;e.on(50,1,'key-a','arp');
 e.sustainPedal(true);
 for(const n of [60,64,67]){e.on(n);e.off(n);}
 messages.length=0;e.sustainPedal(false);assert.deepEqual(messages,[{type:'off'}]);
 e.on(55,1,'key-a',false);
 assert.deepEqual(messages[1],{type:'part-live',part:'arp',note:null});
 assert.equal(messages[2].note,55);
});

test('the worklet starts the voltage sequencer on the transport frame and cancels queued starts',async t=>{
 let Processor;
 globalThis.sampleRate=rate;
 globalThis.currentFrame=0;
 globalThis.AudioWorkletProcessor=class {port={postMessage(){}};};
 globalThis.registerProcessor=(name,ctor)=>{if(name==='tonto-console')Processor=ctor;};
 t.after(()=>{
  delete globalThis.sampleRate;delete globalThis.currentFrame;
  delete globalThis.AudioWorkletProcessor;delete globalThis.registerProcessor;
 });
 await import('../public/dsp.js?transport-test');
 const processor=new Processor(),patch=freshPatch();
 const send=data=>processor.port.onmessage({data});
 const render=count=>{
  processor.process([], [2,1,1,4].map(n=>Array.from({length:n},()=>new Float32Array(count))));
  globalThis.currentFrame+=count;
 };
 patch.sequencer=true;
 send({type:'transport',action:'start',frame:181,sequence:true,tempo:100});
 send({type:'configure',state:patch});
 render(128);assert.equal(processor.core.sequence.gate,0);
 send({type:'configure',state:patch});
 render(53);assert.equal(processor.core.sequence.gate,0);
 render(1);assert.equal(processor.core.sequence.gate,5);
 send({type:'transport',action:'stop',frame:182});
 send({type:'transport',action:'start',frame:300,sequence:true});
 send({type:'transport',action:'stop',frame:182});
 render(128);assert.equal(processor.core.sequence.gate,0);
 send({type:'configure',state:patch});
 render(1);assert.equal(processor.core.sequence.gate,5,'standalone sequence still starts directly');
});
