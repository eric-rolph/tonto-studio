import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {parseMidi,writeMidi} from '../public/midi-file.js';

test.beforeEach(async({page})=>{
 await page.goto('/');
 await expect(page.locator('#recovery-status')).toContainText('ready');
});

test('piano roll keeps the same note selected when crossing a neighbour and supports undo',async({page})=>{
 await page.evaluate(()=>{
  const e=studio.engine;
  e.state.performance.notes=[{at:0,length:.25,note:60,velocity:.8},{at:.25,length:.25,note:67,velocity:1}];
  e.configure();studio.performanceUI.render();
 });
 const roll=page.locator('#note-editor');
 await roll.focus();
 for(const key of [']','ArrowRight','ArrowRight','ArrowUp'])await roll.press(key);
 await expect(page.locator('#roll-selection')).toContainText('C♯4');
 await expect(page.locator('#roll-selection')).toContainText('Note 2 of 2');
 await page.locator('#roll-velocity').fill('90');
 await page.locator('#roll-velocity').press('Tab');
 await page.locator('#roll-duplicate').click();
 const notes=()=>page.evaluate(()=>studio.engine.state.performance.notes);
 expect((await notes()).map(n=>[n.at,n.note])).toEqual([[.25,67],[.5,61],[.75,61]]);
 expect((await notes())[2].velocity).toBeCloseTo(90/127);
 await page.locator('#patch-undo').click();
 expect(await notes()).toHaveLength(2);
 await expect(page.locator('#roll-delete')).toBeDisabled();
});

test('automation points require a precise hit and retain individual curve shapes',async({page})=>{
 await page.locator('#curve-add').click();
 await page.locator('#curve-insert').click();
 const p=page.locator('[aria-label="Automation point 2 at"]');
 await p.fill('2');await p.press('Tab');
 const value=page.locator('[aria-label="Automation point 2 value"]');
 await value.fill('30');await value.press('Tab');
 const shape=page.locator('[aria-label="Automation point 2 curve"]');
 await shape.selectOption('smooth');
 const curve=page.locator('#curve-editor');
 await curve.scrollIntoViewIfNeeded();
 const box=await curve.boundingBox();
 await curve.click({button:'right',position:{x:box.width/4,y:10}});
 await expect(shape).toHaveValue('smooth');
 await page.mouse.move(box.x+box.width/4,box.y+box.height-8);
 await page.mouse.down();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:4});
 await page.mouse.up();
 await expect(p).toHaveValue('4');
 await expect(shape).toHaveValue('smooth');
 await page.setViewportSize({width:360,height:820});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('an unarmed note lane survives a control pass, including a stop while audio is starting',async({page})=>{
 await page.locator('.performance-editor summary').click();
 await page.locator('#performance-add').click();
 await page.locator('#performance-count').selectOption('0');
 await page.locator('#capture-notes').uncheck();
 await page.evaluate(()=>{
  const e=studio.engine;
  window.resumeStart=null;
  window.normalStart=e.start;
  e.start=()=>new Promise(resolve=>window.resumeStart=resolve);
 });
 await page.locator('#performance-record').click();
 await expect(page.locator('#performance-position')).toHaveText('STARTING');
 await page.locator('#performance-stop').click();
 await page.evaluate(()=>{studio.engine.start=normalStart;resumeStart();});
 await expect(page.locator('#performance-position')).toHaveText('STOPPED');
 await page.locator('#performance-record').click();
 await expect(page.locator('#performance-position')).toContainText('REC');
 await page.evaluate(()=>studio.engine.set('moog.cutoff',777));
 await page.locator('#performance-stop').click();
 const clip=await page.evaluate(()=>studio.engine.state.performance);
 expect(clip.notes).toHaveLength(1);
 expect(clip.lanes['moog.cutoff'].at(-1).value).toBe(777);
});

test('MIDI file round trip preserves the bar count, silent bars and distinct channel assignments',async({page})=>{
 const note={at:0,note:48,velocity:.9,length:.25};
 const tracks=[{channel:8,name:'Channel nine',beats:12,notes:[note]},{channel:0,name:'Lead',beats:4,notes:[{...note,note:72}]}];
 const upload=data=>page.locator('#midi-file').setInputFiles({name:'phrase.mid',mimeType:'audio/midi',buffer:Buffer.from(writeMidi(data,124))});
 await upload(tracks);
 await expect(page.locator('#part-name')).toHaveValue('Channel nine / 1');
 await expect(page.locator('#part-channel')).toHaveValue('9');
 const wait=page.waitForEvent('download');
 await page.locator('#midi-export-button').click();
 const bytes=await readFile(await(await wait).path());
 const midi=parseMidi(new Uint8Array(bytes).buffer);
 expect(midi.tracks.map(t=>[t.channel,t.beats,t.notes[0].note])).toEqual([[0,4,72],[8,12,48]]);
 const previous=await page.evaluate(()=>JSON.stringify(studio.engine.state.parts));
 await upload(Array.from({length:6},(_,channel)=>({...tracks[0],channel})));
 await expect(page.locator('#status')).toContainText('No MIDI was imported');
 expect(await page.evaluate(()=>JSON.stringify(studio.engine.state.parts))).toBe(previous);
});

test('changing MIDI output during lookahead stops the previous device and cancels the pending start',async({page})=>{
 await page.evaluate(()=>{
  window.messages=[];
  navigator.requestMIDIAccess=async()=>({
   inputs:new Map(),
   outputs:new Map(['first','second'].map(id=>[id,{
    id,state:'connected',send:bytes=>messages.push([id,bytes[0]]),clear:()=>messages.push([id,'clear'])
   }]))
  });
 });
 await page.locator('#clock-enable').click();
 await expect(page.locator('#clock-output option')).toHaveCount(3);
 await page.locator('#clock-output').selectOption('first');
 await page.evaluate(async()=>{
  const engine=studio.engine;
  await engine.transport.start();
  const output=document.querySelector('#clock-output');
  output.value='second';output.dispatchEvent(new Event('change'));
  const after=engine.ctx.currentTime+.2;
  await new Promise(resolve=>{
   function meter(event){
    if(engine.ctx.currentTime<after)return;
    engine.removeEventListener('meter',meter);
    window.running=event.detail.transport.running;resolve();
   }
   engine.addEventListener('meter',meter);
  });
 });
 expect(await page.evaluate(()=>window.running)).toBe(false);
 expect(await page.evaluate(()=>window.messages)).toEqual([['first',250],['first','clear'],['first',252]]);
});
