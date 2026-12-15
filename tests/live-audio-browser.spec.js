import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
 await page.route('https://static.cloudflareinsights.com/beacon.min.js',route=>route.fulfill({contentType:'application/javascript',body:''}));
 await page.goto('/');
});

test('the scope meters opposite-phase channels independently and identifies a hard pan',async({page})=>{
 await page.locator('#power').click();
 await expect(page.locator('#audio-state')).toHaveText('AUDIO RUNNING');
 await page.evaluate(()=>{
  const engine=studio.engine,ctx=engine.ctx;
  const oscillator=ctx.createOscillator(),left=ctx.createGain(),right=ctx.createGain();
  const stereo=ctx.createChannelMerger(2);
  left.gain.value=.2;right.gain.value=-.2;
  oscillator.connect(left).connect(stereo,0,0);
  oscillator.connect(right).connect(stereo,0,1);
  stereo.connect(engine.bus);oscillator.start();
  window.silenceRight=()=>{right.gain.value=0;};
 });
 const peak=()=>page.locator('#out-meter').evaluate(meter=>meter.value);
 await expect.poll(peak).toBeGreaterThan(.1);
 await expect(page.locator('.signal-channels')).toHaveText(/L -[\d.]+\s+R -[\d.]+ dBFS/);
 await page.evaluate(()=>window.silenceRight());
 await expect(page.locator('.signal-channels')).toHaveText(/L -[\d.]+\s+R −∞ dBFS/);
 expect(await peak()).toBeGreaterThan(.1);
 await page.locator('#power').click();
 await expect(page.locator('.signal-channels')).toHaveText('L −∞ R −∞ dBFS');
});

test('pre-start mute silences the worklet and tape without stopping the source meter',async({page})=>{
 await page.evaluate(()=>{
  const e=studio.engine;
  e.setMonitorMix(['moog']);
  e.on(60,.9,'live-key');
  e.addEventListener('meter',({detail})=>window.mixerPeaks=detail.cabinetPeaks);
 });
 await page.locator('#power').click();
 await expect.poll(()=>page.evaluate(()=>window.mixerPeaks?.moog)).toBeGreaterThan(.005);
 const peak=()=>page.locator('#out-meter').evaluate(meter=>meter.value);
 await expect.poll(peak).toBeLessThan(.00001);
 await page.evaluate(()=>studio.tape.record());
 await page.waitForFunction(()=>studio.tape.chunks.length>0);
 const level=await page.evaluate(async()=>{
  const {tape,engine}=studio;
  await tape.stopRecord();engine.setMonitorMix([]);
  return tape.takes[0].wet.getChannelData(0).reduce((peak,s)=>Math.max(peak,Math.abs(s)),0);
 });
 expect(level).toBe(0);
 await expect.poll(peak).toBeGreaterThan(.005);
});

test('an interrupted audio graph setup can be retried without reloading the session',async({page})=>{
 await page.evaluate(()=>{
  studio.engine.set('moog.cutoff',823);
  const original=window.AudioWorkletNode;
  window.AudioWorkletNode=class {
   constructor(){window.AudioWorkletNode=original;throw new Error('Audio graph interrupted');}
  };
 });
 await page.locator('#power').click();
 await expect(page.locator('#status')).toContainText('Audio graph interrupted');
 expect(await page.evaluate(()=>studio.engine.ctx)).toBeNull();
 await page.locator('#power').click();
 await expect(page.locator('#audio-state')).toHaveText('AUDIO RUNNING');
 const cutoff=await page.evaluate(()=>{studio.engine.on(60);return studio.engine.params['moog.cutoff'];});
 expect(cutoff).toBe(823);
 await expect.poll(()=>page.locator('#out-meter').evaluate(m=>m.value)).toBeGreaterThan(.005);
});
