import {test,expect} from '@playwright/test';
import {floatWav} from '../public/reference-audio.js';

test('the library keeps keyboard focus on its selected row and can reset an empty search',async({page})=>{
 await page.goto('/');
 await page.locator('#browse-library').click();
 const rows=page.locator('.library-result');
 const active=page.locator('.library-result[aria-pressed=true]');
 await page.locator('#library-search').press('ArrowDown');
 await expect(rows.first()).toBeFocused();
 await page.keyboard.press('End');
 await expect(rows.last()).toBeFocused();
 await page.keyboard.press('ArrowUp');
 await expect(rows.nth(22)).toBeFocused();
 await expect(active).toBeFocused();
 await expect(page.locator('#library-name')).toHaveText(await active.locator('strong').textContent());
 await page.keyboard.press('Home');
 await page.keyboard.press('Space');
 await expect(page.locator('#library-status')).toContainText(/preview/i);
 await page.locator('#library-search').fill('nonexistent-sound-xyz');
 await expect(page.locator('[data-action="load"]')).toBeDisabled();
 await page.locator('[data-action="reset"]').click();
 await expect(page.locator('#library-search')).toBeFocused();
 await expect(rows).toHaveCount(24);
 await expect(rows.first()).toHaveAttribute('aria-pressed','true');
 await expect(rows.first()).toBeInViewport();
});

test('a renamed patch keeps its favorite and deleting it clears that favorite',async({page})=>{
 await page.goto('/');
 await page.locator('#browse-library').click();
 await page.locator('#library-save summary').click();
 await page.locator('#library-save-submit').click();
 await page.locator('[data-action="favorite"]').click();
 await page.locator('[data-action="edit"]').click();
 await page.locator('#library-save-name').fill('Edited favorite');
 await page.locator('#library-save-submit').click();
 await page.locator('#library-scope').selectOption('favorites');
 await expect(page.locator('#library-name')).toHaveText('Edited favorite');
 page.once('dialog',d=>d.accept());
 await page.locator('[data-action="delete"]').click();
 await expect(page.locator('#library-results')).toContainText('Mark a patch as a favorite');
});

test('the reference catalog combines filters and its plots respond to mobile resizing',async({page})=>{
 await page.goto('/reference.html');
 await page.locator('#filter').selectOption('ems');
 await page.locator('#catalog-search').fill('no matches xyz');
 await expect(page.locator('#source-count')).toContainText('No sources found');
 await page.locator('#catalog-search').fill('EMS');
 await expect(page.locator('.reference-card')).toHaveCount(3);
 await expect(page.locator('.plots')).not.toBeVisible();
 const signal=Float32Array.from({length:6000},(_,i)=>.12*Math.sin(2*Math.PI*i*180/24000));
 await page.locator('#reference-file').setInputFiles({name:'note.wav',mimeType:'audio/wav',buffer:Buffer.from(floatWav([signal],24000))});
 await expect(page.locator('#rate')).toBeDisabled();
 await expect(page.locator('#rate')).toHaveValue('24000');
 await page.locator('#render').click();
 await expect(page.locator('.plots')).toBeVisible();
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:850});
  await expect.poll(()=>page.locator('#wave').evaluate(c=>c.width===Math.round(c.clientWidth*devicePixelRatio))).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await page.locator('#note').fill('55');
 await page.locator('#note').blur();
 await expect(page.locator('.plots')).toBeHidden();
 await expect(page.locator('#render-info')).toBeEmpty();
});
