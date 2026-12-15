import test from 'node:test';
import assert from 'node:assert/strict';
import {PerformanceClock, performanceDefaults} from '../public/performance-model.js';
import {TransportClock} from '../public/transport-core.js';
import {midiClipBars, parseMidi, writeMidi} from '../public/midi-file.js';

test('Stop during lookahead cancels transport, but a later explicit start still works',()=>{
 const clock=new TransportClock(48000);
 clock.command({action:'start',frame:4800,tempo:180});
 clock.command({action:'tempo',frame:9600,tempo:95});
 clock.command({action:'stop',frame:960});
 assert.equal(clock.tick(960),null);
 assert.equal(clock.tick(9600),null);
 assert.equal(clock.generation,0);
 clock.command({action:'start',frame:14400,beat:2,tempo:120});
 assert.equal(clock.tick(14400),2);
 assert.equal(clock.tick(38400),3);
});

test('Continue skips expired notes and restores held notes without retriggering the phrase',()=>{
 const voices=[];
 const clock=new PerformanceClock(48000,note=>voices.push(note),()=>{});
 clock.start({...performanceDefaults(),notes:[
  {at:0,length:.25,note:60,velocity:1},
  {at:.25,length:.25,note:62,velocity:1},
  {at:.5,length:1,note:67,velocity:1},
  {at:.75,length:1,note:72,velocity:.9}
 ]},{tempo:60});
 clock.tick(48000);
 assert.equal(voices.length,1);
 assert.deepEqual([voices[0].note,voices[0].lower,voices[0].upper],[72,67,72]);
 clock.tick(84000);
 assert.equal(voices.at(-1),null);
 clock.liveOn({note:47,velocity:.8});
 assert.equal(voices.at(-1).lower,47);
 assert.equal(voices.at(-1).upper,47);
});

test('automation samples each control interval across scaled transport frames',()=>{
 const values=[];
 const clock=new PerformanceClock(48000,()=>{},(_,value)=>values.push(value));
 clock.start({...performanceDefaults(),lanes:{cutoff:[{at:0,value:0,curve:'linear'},{at:1,value:48000}]}},{tempo:60});
 // At 180 BPM the transport advances three virtual frames per rendered sample.
 for(let frame=0;frame<=96;frame+=3)clock.tick(frame);
 assert.deepEqual(values.map(Math.round),[0,33,66,96]);
 clock.tick(48000*8);
 assert.equal(values.at(-1),0);
});

test('MIDI preserves silent tails, clip lengths, consecutive notes and short gates',()=>{
 const tracks=[{name:'Phrase',channel:8,beats:12,notes:[
  {at:0,length:1,note:60,velocity:1},
  {at:1,length:1/4800,note:60,velocity:1}
 ]}];
 const [parsed]=parseMidi(writeMidi(tracks,120).buffer).tracks;
 assert.equal(parsed.beats,12);
 assert.deepEqual(midiClipBars(parsed),[2,1]);
 assert.equal(parsed.notes[0].length,1);
 assert.ok(Math.abs(parsed.notes[1].length-1/960)<1e-10);
 assert.deepEqual(midiClipBars({...parsed,beats:4}),[1]);
 assert.deepEqual(midiClipBars({...parsed,beats:40}),[8,2]);
 assert.throws(()=>midiClipBars({...parsed,beats:1e12}),/128 bars/);
 assert.throws(()=>writeMidi([{...tracks[0],beats:1e12}]),/out of range/);
});
