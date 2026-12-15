import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {encodeWav} from '../public/wav.js';

async function download(page,button){
  const [file]=await Promise.all([page.waitForEvent('download'),button.click()]);
  return file.path();
}

test('import, loop export, stem export and session recall stay offline with exact frame counts',async({page})=>{
  await page.goto('/');
  await expect(page.locator('#recovery-status')).toContainText('ready');
  const samples=new Float32Array(48000).fill(.8);
  const buffer=Buffer.from(await encodeWav([samples],48000,32).arrayBuffer());
  await page.locator('#import-audio').setInputFiles({name:'Layer.wav',mimeType:'audio/wav',buffer});
  await expect(page.locator('.take')).toHaveCount(1);
  await page.locator('.take-edit summary').click();
  const start=page.getByLabel('Layer.wav Trim in (s)',{exact:true});
  await start.fill('0.25');
  await start.blur();
  await page.locator('.take-controls').getByText('Mute',{exact:true}).click();
  await expect(start).toBeVisible();
  await page.locator('.take-controls').getByText('Mute',{exact:true}).click();
  await page.locator('.take-controls').getByText('Reverse',{exact:true}).click();
  await expect(start).toHaveValue('0.25');
  await page.getByLabel('Layer.wav Take name').fill('Backing');
  await page.getByLabel('Layer.wav Take name').blur();
  await expect(page.getByLabel('Backing Trim in (s)')).toBeVisible();

  await page.locator('#wav-format').selectOption('32');
  const exportMix=page.locator('#export-mix');
  const full=await readFile(await download(page,exportMix));
  expect(full.readUInt32LE(52)).toBe(36000*8);
  await page.locator('#transport-tempo').fill('120');
  await page.locator('#transport-tempo').blur();
  await page.locator('#tape-loop-bars').selectOption('1');
  await page.locator('#loop').check();
  await expect(page.locator('#mix-region')).toContainText('One loop (2.000 s)');
  const loop=await readFile(await download(page,exportMix));
  expect(loop.readUInt32LE(52)).toBe(96000*8);
  expect(loop.readFloatLE(56+72000*8)).toBe(0);
  const source=await readFile(await download(page,page.locator('.take-buttons button')));
  expect(source.equals(buffer)).toBe(true);
  const session=await download(page,page.locator('#save-session'));
  await page.getByRole('button',{name:'Reset trim & fades'}).click();
  await expect(page.getByLabel('Backing Trim in (s)')).toHaveValue('0');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#open-session').setInputFiles(session);
  await expect(page.locator('#status')).toContainText('Session restored');
  expect(await page.evaluate(()=>studio.tape.takes[0].trimStart)).toBe(.25);
  expect(await page.evaluate(()=>!!studio.engine.ctx)).toBe(false);
});

test('a hot mix reports clipping and float export preserves headroom',async({page})=>{
  await page.goto('/');
  await expect(page.locator('#recovery-status')).toContainText('ready');
  await page.evaluate(()=>{
    const tape=studio.tape;
    const wet=new AudioBuffer({length:4800,numberOfChannels:2,sampleRate:48000});
    wet.getChannelData(1).fill(.8);
    tape.takes=['a','b'].map(id=>({id,name:id,wet,wetGain:1,rate:1,offset:0}));
    tape.saturation=0;
    tape.changed();
  });
  const exportMix=page.locator('#export-mix');
  await download(page,exportMix);
  await expect(page.locator('#tape-export-status')).toContainText('mix clipped');
  await page.locator('#wav-format').selectOption('32');
  const float=await readFile(await download(page,exportMix));
  expect(float.readFloatLE(56+512*8+4)).toBeCloseTo(1.6,4);
  await expect(page.locator('#tape-export-status')).not.toContainText('clipped');
});
