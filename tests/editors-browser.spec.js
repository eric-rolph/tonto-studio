import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
 await page.goto('/');
 await expect(page.locator('#recovery-status')).toContainText('ready');
});

test('part selectors follow focus, mute, channel and clip edits without losing the shared phrase',async({page})=>{
 const moog=page.locator('#part-overview [data-part=moog]');
 await page.locator('.performance-editor > summary').click();
 await page.locator('#performance-add').click();
 await expect(page.locator('#part-settings')).toBeHidden();
 await moog.click();
 await expect(moog).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#part-focus')).toHaveValue('moog');
 await expect(page.locator('#performance-summary')).toContainText('0 notes');
 await page.locator('#part-enabled').check();
 await page.locator('#part-channel').fill('14');
 await page.locator('#part-channel').press('Tab');
 await expect(moog).toContainText('Ch 14 · On');
 await page.locator('#part-mute').check();
 await expect(moog).toContainText('Muted');
 await page.locator('#clip-new').click();
 await expect(page.locator('#clip-source')).toContainText('Clip 2');
 await page.locator('#part-name').fill('Intro');
 await page.locator('#part-name').press('Tab');
 await expect(page.locator('#clip-source')).toContainText('Intro');
 await page.locator('#part-overview [data-part=""]').click();
 await expect(page.locator('#performance-summary')).toContainText('1 note');
 await expect(page.locator('#part-settings')).toBeHidden();
});

test('the beat ruler, note readout, and numeric edits stay aligned with the selected note',async({page})=>{
 await expect(page.locator('#roll-ruler .bar')).toHaveText(['1.1','2.1']);
 await page.locator('#roll-span').selectOption('4');
 await page.locator('#roll-start').fill('4');
 await page.locator('#roll-start').press('Tab');
 await expect(page.locator('#roll-ruler .bar')).toHaveText('2.1');
 await page.locator('#roll-draw').click();
 await page.locator('#note-editor').click({position:{x:25,y:140}});
 await expect(page.locator('#performance-summary')).toContainText('1 note');
 await page.locator('#roll-pitch').fill('60');
 await page.locator('#roll-pitch').press('Tab');
 await page.locator('#roll-length').fill('1.25');
 await page.locator('#roll-length').press('Tab');
 await expect(page.locator('#roll-pitches .active')).toHaveText('C4');
 await expect(page.locator('#roll-selection')).toContainText('Length 1.25');
 await page.locator('#curve-editor').click({position:{x:20,y:55}});
 await expect(page.locator('#curve-readout')).toContainText('1 point');
 await page.locator('#performance-play').click();
 await expect(page.locator('#performance-position')).toContainText('PLAY');
 await page.locator('#performance-stop').click();
 await expect(page.locator('#roll-playhead')).toBeHidden();
});

test('transport pulses stop and browser-reported output properties are readable',async({page})=>{
 await page.locator('#transport-play').click();
 await expect(page.locator('#transport-pulse .on')).toHaveCount(1);
 await page.locator('#transport-stop').click();
 await expect(page.locator('#transport-pulse .on')).toHaveCount(0);
 await page.locator('#device-check').click();
 await expect(page.locator('#output-readouts')).toContainText('48 kHz');
 await expect(page.locator('#output-readouts')).toContainText('Stereo');
 await page.locator('#calibration-panel > summary').click();
 await page.locator('#calibration-unit').selectOption('tape');
 await expect(page.locator('.calibration-check')).toBeHidden();
 await expect(page.locator('[data-calibration=bandwidth]')).toBeVisible();
});

test('open editors and device checks fit narrow and wide screens',async({page})=>{
 await page.locator('#hardware-panel > summary').click();
 await page.locator('#calibration-panel > summary').click();
 await page.locator('#part-focus').selectOption('ems');
 await page.locator('#part-name').fill('x'.repeat(80));
 await page.locator('#part-name').press('Tab');
 await page.locator('#curve-insert').click();
 await page.locator('.performance-editor > summary').click();
 await page.locator('#performance-add').click();
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:970});
  const overflow=await page.evaluate(()=>[...document.querySelectorAll('#studio-transport,#hardware-panel,#calibration-panel,#output-routing,#instrument-parts,#performance-memory,#clip-editor')]
   .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id));
  expect(overflow).toEqual([]);
 }
});
