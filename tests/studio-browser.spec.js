import {test,expect} from '@playwright/test';

test.beforeEach(async ({page})=>{
  await page.route('https://static.cloudflareinsights.com/**',route=>route.fulfill({contentType:'application/javascript',body:''}));
  await page.goto('/');
  await expect(page.locator('#recovery-status')).toContainText('ready');
});

test('section picker keeps a loose cable and the rack keyboard stops a real take',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.locator('[data-jack="bridge.mic"]').click();
  await page.locator('#studio-map-open').click();
  await page.locator('#studio-map a[href="#cab-moog"]').click();
  await expect(page.locator('#cab-moog')).toBeFocused();
  await expect(page.locator('.pending-cable')).toHaveCount(1);
  await page.locator('[data-jack="moog.audio"]').click();
  await expect(page.locator('#patch-path')).toContainText('Master console → Moog 55');
  await page.locator('#monitor-keys').click();
  await expect(page.locator('.performance')).toHaveClass(/docked/);
  await page.locator('#desk-record').click();
  await expect(page.locator('#record')).toHaveAttribute('aria-pressed','true');
  await page.locator('#monitor-stop').click();
  await expect(page.locator('.take')).toHaveCount(1);
  await page.locator('#monitor-keys').click();
  await expect(page.locator('.performance')).not.toHaveClass(/docked/);
});

test('spectrum reads the live signal without changing gain or time controls',async ({page})=>{
  await page.locator('#scope-window').selectOption('5');
  await page.locator('#scope-gain').selectOption('8');
  const master=await page.locator('#master').inputValue();
  await page.locator('#spectrum').click();
  await expect(page.locator('#scope-window')).not.toBeVisible();
  await page.locator('#power').click();
  await page.keyboard.down('a');
  await expect(page.locator('#held-notes')).toHaveText('C4');
  await expect(page.locator('#scope-state')).toHaveText('LIVE · Hz');
  await expect.poll(()=>page.locator('#scope').evaluate(canvas=>{
    const {width,height}=canvas;
    const pixels=canvas.getContext('2d').getImageData(0,0,width,Math.floor(height*.75)).data;
    let trace=0;
    for(let i=0;i<pixels.length;i+=4) if(pixels[i]>190 && pixels[i+1]>125 && pixels[i+2]<150) trace++;
    return trace;
  })).toBeGreaterThan(8);
  await page.keyboard.up('a');
  await expect(page.locator('#held-notes')).toBeEmpty();
  await page.locator('#spectrum').click();
  await expect(page.locator('#scope-window')).toHaveValue('5');
  await expect(page.locator('#scope-gain')).toHaveValue('8');
  await expect(page.locator('#master')).toHaveValue(master);
});

test('matrix focus follows the cursor and cables highlight both ends',async ({page})=>{
  const plug=page.locator('[data-jack="moog.audio"]');
  await plug.focus();
  await expect(page.locator('.jack.traced')).toHaveCount(2);
  await expect(page.locator('.traced-path')).toContainText('Moog 55');
  await page.setViewportSize({width:320,height:768});
  await page.locator('[data-cell="0:0"]').focus();
  await expect(page.locator('.jack.traced')).toHaveCount(0);
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  const pin=page.locator('[data-cell="1:15"]');
  await expect(pin).toBeFocused();
  await expect(pin).toBeInViewport();
  await expect(page.locator('#matrix-point')).toContainText('Oscillator 2 → Feedback');
  await expect(page.locator('.matrix-col.axis')).toHaveText('Feedback');
  await page.keyboard.press('Space');
  await expect(pin).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Home');
  await expect(page.locator('[data-cell="1:0"]')).toBeInViewport();
  expect(await page.locator('.matrix-row').evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth))).toBe(true);
});

test('guide topics, docked controls and active navigation fit small screens',async ({page})=>{
  await page.locator('#help').click();
  await page.locator('#guide nav').getByText('Live signal',{exact:true}).click();
  await expect(page.locator('#guide article')).toContainText('Spectrum');
  await page.setViewportSize({width:320,height:768});
  await page.locator('#guide select').selectOption({label:'EMS matrix'});
  await expect(page.locator('#guide article h2:visible')).toHaveText('EMS matrix');
  await page.keyboard.press('Escape');
  await page.locator('#studio-map-open').click();
  await page.locator('#studio-map a[href="#tape"]').click();
  await expect(page.locator('.rack-links a[href="#tape"]')).toHaveAttribute('aria-current','location');
  for (const width of [1440,1101,1024,960,768,390,320]) {
    await page.setViewportSize({width,height:768});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    const bands=page.locator('#cab-fx .module:nth-child(3) .control');
    expect(await bands.evaluateAll(controls=>controls.every(el=>el.scrollWidth<=el.clientWidth))).toBe(true);
  }
});
