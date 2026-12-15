import test from 'node:test';
import assert from 'node:assert/strict';
import {TapePlaybackCore,tapeDuration} from '../public/tape-core.js';
import {encodeWav,renderChannels} from '../public/wav.js';
import {packSession,unpackSession} from '../public/session.js';
import {Tape} from '../public/tape.js';

const rate=48000;
const take=(id,data)=>({id,wet:{rate,channels:[data]},wetGain:1,rate:1,offset:0});
const ramp=Float32Array.from({length:rate},(_,i)=>i/rate);

test('a pending audio decode cannot add a stale take to a replacement session',async()=>{
  let finish;
  const started=Promise.withResolvers();
  const tape=new Tape({ctx:{decodeAudioData:()=>new Promise(resolve=>{finish=resolve;started.resolve();})}});
  const pending=tape.importFile(new Blob(['audio']));
  await started.promise;
  tape.takes=[{id:'restored'}];
  finish({numberOfChannels:1,duration:1,length:ramp.length,getChannelData:()=>ramp});
  await assert.rejects(pending,/deck changed/);
  assert.deepEqual(tape.takes,[{id:'restored'}]);
});

test('take-length and musical loops only repeat at the chosen audio boundary',()=>{
  const source=take('a',ramp);
  const options={loop:false,loopBars:1,tempo:120};
  assert.equal(tapeDuration([source],options),1);
  const core=new TapePlaybackCore(rate);
  core.configure([source],options);
  core.start();
  assert.equal(core.renderFrames,48000);
  for(let i=0;i<rate;i++)core.tick(i);
  assert.ok(core.out[0]>.99);
  core.tick(rate);
  assert.equal(core.running,false);
  core.configure(null,{loop:true});
  core.start();
  assert.equal(core.renderFrames,96000);
  for(let i=0;i<2*rate;i++)core.tick(i);
  assert.equal(core.cycle,0);
  assert.ok(Math.abs(core.out[0])<.0001);
  core.tick(2*rate);
  assert.equal(core.cycle,1);
  assert.equal(tapeDuration([{...source,muted:true}],{...options,loop:true}),0);
});

test('slow playback never interpolates excluded samples across either trim edge',()=>{
  for(const reverse of [false,true]){
    const core=new TapePlaybackCore(rate);
    const source={...take('trim',Float32Array.of(0,0,1)),trimEnd:2/rate};
    core.configure([source],{speed:.5,reverse});
    core.start();
    assert.equal(core.renderFrames,4);
    assert.deepEqual(Array.from({length:4},(_,i)=>core.tick(i)[0]),[0,0,0,0]);

    // Fractional cuts and a microphone stem at a different sample rate.
    source.wet.channels=[Float32Array.of(1,0,0,1)];
    source.dry={rate:rate/2,channels:[Float32Array.of(1,0,1)]};
    source.dryGain=1;
    source.trimStart=.5/rate;
    source.trimEnd=2.5/rate;
    core.configure([source],{speed:.25,reverse});
    core.start();
    assert.equal(core.renderFrames,8);
    for(let i=0;i<8;i++)assert.deepEqual([...core.tick(i)],[0,0]);
  }
});

test('changing mute, speed and offset during a take keeps layers synchronized',()=>{
  const lead=take('lead',ramp),bed=take('bed',new Float32Array(rate));
  const core=new TapePlaybackCore(rate);
  core.configure([lead,bed],{});
  core.start();
  for(let i=0;i<12000;i++)core.tick(i);
  core.configure([{id:'lead',muted:true},{id:'bed'}],{});
  for(let i=12000;i<24000;i++)core.tick(i);
  assert.equal(core.out[0],0);
  core.configure([{id:'lead',muted:false},{id:'bed'}],{});
  for(let i=24000;i<24020;i++)core.tick(i);
  assert.ok(Math.abs(core.out[0]-.5)<.001);
  core.configure(null,{speed:2});
  for(let i=24020;i<30020;i++)core.tick(i);
  assert.ok(Math.abs(core.out[0]-.75)<.001);
  core.configure([{id:'lead',offset:.75},{id:'bed'}],{});
  for(let i=30020;i<36000;i++)core.tick(i);
  assert.equal(core.out[0],0);
  for(let i=36000;i<42000;i++)core.tick(i);
  assert.ok(Math.abs(core.out[0]-.25)<.001);
});

test('playback phase and render length are independent of the audio context start time',()=>{
  const mix={...take('lead',ramp),trimStart:.3,trimEnd:.4,offset:.05};
  const live=new TapePlaybackCore(rate),bounce=new TapePlaybackCore(rate);
  for(const core of [live,bounce])core.configure([mix],{wow:.02,flutter:.005,speed:.5});
  live.start(123456);
  bounce.start();
  assert.equal(live.renderFrames,12000);
  for(let i=0;i<live.renderFrames;i++)assert.equal(live.tick(123456+i)[0],bounce.tick(i)[0]);
});

test('odd mono 24-bit data is padded correctly and peak reporting precedes PCM clipping',async()=>{
  const channel=new Float32Array([1.25,-1,.25]);
  const {blob,peak}=renderChannels([channel],rate,24);
  assert.equal(peak,1.25);
  const pcm=new DataView(await blob.arrayBuffer());
  assert.equal(pcm.byteLength,54);
  assert.equal(pcm.getUint32(4,true),46);
  assert.equal(pcm.getUint32(40,true),9);
  assert.equal(pcm.getUint8(46),127);
  assert.equal(pcm.getUint8(53),0);
  const float=new DataView(await encodeWav([channel],rate,32).arrayBuffer());
  assert.equal(float.getFloat32(56,true),1.25);
  assert.throws(()=>encodeWav([new Float32Array([NaN])],rate,24),/nonfinite/);
});

test('out-of-range session trims are repaired to an audible frame within the take',async()=>{
  const wet={sampleRate:rate,length:4800,numberOfChannels:1,getChannelData:()=>ramp.slice(0,4800)};
  const file=packSession('test',{}, {takes:[{wet,trimStart:17,trimEnd:2}]});
  const {takes:[restored]}=await unpackSession(file,'test');
  assert.ok(restored.trimStart>=0&&restored.trimStart<restored.trimEnd);
  assert.ok(restored.trimEnd<=.1);
  assert.ok(Math.abs((restored.trimEnd-restored.trimStart)*rate-1)<1e-9);
});
