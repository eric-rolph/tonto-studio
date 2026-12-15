import {test,expect} from '@playwright/test';

test.beforeEach(async ({page})=>{
  await page.route('https://static.cloudflareinsights.com/**',route=>route.fulfill({contentType:'application/javascript',body:''}));
  await page.goto('/');
  await expect(page.locator('#recovery-status')).toContainText('ready');
});

test('desk channels mirror the patch and isolate only the selected mix outputs',async({page})=>{
  const level=page.getByRole('slider',{name:'Moog level',exact:true});
  const rack=page.locator('[data-param="moog.level"]');
  await level.press('End');
  await expect(rack).toHaveValue('1');
  await rack.press('Home');
  await expect(level).toHaveValue('0');
  await level.press('End');
  await page.getByRole('button',{name:'Solo Moog'}).click();
  await page.getByRole('button',{name:'Solo EMS'}).click();
  expect(await page.evaluate(()=>[...studio.engine.monitorMuted])).toEqual(['buchla','arp','euro','fx']);
  await page.getByRole('button',{name:'Mute Moog'}).click();
  await expect(page.getByRole('button',{name:'Solo Moog'})).toHaveAttribute('aria-pressed','false');
  await page.locator('#next-patch').click();
  await expect(page.locator('#preset')).toHaveValue('02 / West coast cycles');
  await expect(page.locator('#reset-mix')).toBeDisabled();
  await expect(level).toHaveValue('0');
  await page.locator('#prev-patch').click();
  await expect(level).toHaveValue('0.65');
  expect(await page.evaluate(()=>studio.engine.monitorMuted.size)).toBe(0);
});

test('Undo during capture preserves Redo and keeps silent mixer channels muted',async({page})=>{
  await page.getByRole('button',{name:'Mute Moog'}).click();
  await page.locator('#performance-count').selectOption('0');
  await page.locator('#performance-record').click();
  await expect(page.locator('#performance-position')).toContainText('REC');
  await page.keyboard.down('a');
  await expect(page.locator('.pressed')).toHaveCount(1);
  await page.keyboard.up('a');
  await expect.poll(()=>page.evaluate(()=>studio.engine.snapshotPerformance().notes.length)).toBe(1);
  await page.keyboard.press('Control+z');
  await expect(page.locator('#performance-position')).toHaveText('STOPPED');
  await expect(page.locator('#performance-summary')).toContainText('0 notes');
  await expect(page.locator('#patch-redo')).toBeEnabled();
  await page.locator('#patch-redo').click();
  await expect(page.locator('#performance-summary')).toContainText('1 note');
  await expect(page.getByRole('button',{name:'Mute Moog'})).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>studio.engine.monitorMuted.has('moog'))).toBe(true);
});

test('the finder reveals hidden controls and connects a loose cable across cabinets',async({page})=>{
  await page.keyboard.press('/');
  const search=page.locator('#finder-search');
  await search.fill('arp v3fine');
  await search.press('Enter');
  await expect(page.locator('[data-param="arp.v3fine"]')).toBeFocused();
  await expect(page.locator('#power')).toHaveAttribute('aria-pressed','false');
  await page.locator('[data-jack="bridge.mic"]').click();
  await page.locator('.rack-nav a[href="#cab-moog"]').click();
  await expect(page.locator('.pending-cable')).toHaveCount(1);
  await page.locator('#finder-open').click();
  await search.fill('moog filter audio');
  await search.press('Enter');
  await expect(page.locator('#finder')).not.toBeVisible();
  await expect(page.locator('[data-jack="moog.audio"]')).toBeFocused();
  expect(await page.evaluate(()=>studio.engine.routes['moog.audio'])).toBe('bridge.mic');
});

test('precise values use physical units and support undo, fine drag and reset',async({page})=>{
  const value=page.locator('[data-value="moog.cutoff"]'), dial=page.locator('[data-dial="moog.cutoff"]');
  const cutoff=()=>page.evaluate(()=>studio.engine.params['moog.cutoff']);
  await value.click();
  await page.locator('#exact-value').fill('741.5');
  await page.locator('#exact-value').press('Enter');
  expect(await cutoff()).toBe(741.5);
  await page.keyboard.press('Control+z');
  expect(await cutoff()).toBe(240);
  await dial.scrollIntoViewIfNeeded();
  const box=await dial.boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2-18);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect(await cutoff()).toBeCloseTo(240*(14000/30)**.01);
  await dial.dblclick();
  expect(await cutoff()).toBe(650);
});

test('the keyboard is immediately reachable and the desk controls the real tape and transport',async({page})=>{
  for (const width of [320,390,560,768,1000,1101,1366,1920]){
    await page.setViewportSize({width,height:768});
    await expect(page.locator('[data-note="60"]')).toBeInViewport({ratio:1});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.locator('#desk-tempo').fill('126');
  await page.locator('#desk-tempo').press('Tab');
  await expect(page.locator('#transport-tempo')).toHaveValue('126');
  await page.locator('#desk-play').click();
  await expect(page.locator('#desk-play')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#sequence')).toHaveAttribute('aria-pressed','true');
  await page.locator('#desk-stop').click();
  await expect(page.locator('#sequence')).toHaveAttribute('aria-pressed','false');
  await page.locator('#desk-record').click();
  await expect(page.locator('#record')).toHaveAttribute('aria-pressed','true');
  await page.locator('[data-note="60"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.down('Enter');
  await expect(page.locator('[data-note="61"]')).toHaveClass(/pressed/);
  await expect.poll(()=>page.locator('#out-meter').evaluate(el=>el.value)).toBeGreaterThan(.001);
  await page.keyboard.up('Enter');
  await page.locator('#desk-stop').click();
  await expect(page.locator('.take')).toHaveCount(1);
  expect(await page.evaluate(()=>studio.tape.takes[0].wet.getChannelData(0).some(v=>Math.abs(v)>.001))).toBe(true);
});

test('a canceled mic request disposes of a late stream without changing its cables',async({page})=>{
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>window.deliverMic=()=>{
      const ctx=studio.engine.ctx;
      window.deviceStream=ctx.createMediaStreamDestination().stream;
      resolve(deviceStream);
    });
  });
  await page.locator('#mic').click();
  await page.waitForFunction(()=>!!window.deliverMic);
  await expect(page.locator('#mic')).toHaveText('Cancel mic');
  await page.locator('#mic').click();
  await page.evaluate(()=>window.deliverMic());
  await expect.poll(()=>page.evaluate(()=>deviceStream.active)).toBe(false);
  await expect(page.locator('#mic')).toHaveText('Enable mic');
});

test('turning library pages selects a visible patch and import identifies the current file',async({page})=>{
  await page.locator('#browse-library').click();
  await page.locator('[data-action="next"]').click();
  await expect(page.locator('.library-result[aria-pressed=true] strong')).toHaveText(await page.locator('#library-name').textContent());
  await page.locator('[data-action="close"]').click();
  const patch=await page.evaluate(()=>studio.engine.state);
  await page.locator('#import-patch').setInputFiles({name:'Bass take.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(patch))});
  await expect(page.locator('#preset option:checked')).toHaveText('Bass take.json');
  await page.locator('#next-patch').click();
  await expect(page.locator('#preset')).toHaveValue('01 / Living bass');
});
