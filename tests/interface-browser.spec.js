import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
 await page.route('https://static.cloudflareinsights.com/beacon.min.js',r=>r.fulfill({status:200,contentType:'application/javascript',body:''}));
});

test('patch and tape imports open from the keyboard',async({page})=>{
 await page.goto('/');
 for(const id of ['import-patch','import-audio']){
  const chooser=page.waitForEvent('filechooser');await page.locator(`[data-file-for="${id}"]`).press('Enter');
  const file=await chooser;expect(await file.element().getAttribute('id')).toBe(id);await file.setFiles([]);
 }
});

test('rack navigation stays visible, follows the rack, and leaves headings unobscured',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 await page.locator('.rack-nav a[href="#cab-buchla"]').click();await expect(page.locator('.rack-nav a[href="#cab-buchla"]')).toHaveAttribute('aria-current','location');
 const positions=await page.evaluate(()=>({nav:document.querySelector('.rack-nav').getBoundingClientRect().toJSON(),cab:document.querySelector('#cab-buchla').getBoundingClientRect().toJSON()}));expect(positions.nav.top).toBeLessThanOrEqual(1);expect(positions.cab.top).toBeGreaterThanOrEqual(positions.nav.bottom);
 await page.locator('#cab-fx').evaluate(el=>el.scrollIntoView({block:'start'}));await expect(page.locator('.rack-nav a[href="#cab-fx"]')).toHaveAttribute('aria-current','location');
 await page.setViewportSize({width:390,height:844});await page.locator('.rack-nav a[href="#tape"]').click();await expect(page.locator('.rack-nav a[href="#tape"]')).toHaveAttribute('aria-current','location');expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('reference audio and patch pickers can both be opened with the keyboard',async({page})=>{
 await page.goto('/reference.html');
 for(const id of ['reference-file','patch-file']){const chooser=page.waitForEvent('filechooser');await page.locator(`[data-file-for="${id}"]`).press('Enter');const file=await chooser;expect(await file.element().getAttribute('id')).toBe(id);await file.setFiles([]);}
});

test('desktop viewports and reference lab load with zero console errors or warnings and unclipped matrix headers',async({page})=>{
 for(const viewport of [{width:1440,height:900},{width:1280,height:800}]){
  const pageErrors=[],consoleIssues=[],failedRequests=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')consoleIssues.push(`${m.type()}: ${m.text()}`);});
  page.on('response',r=>{if(r.status()>=400)failedRequests.push(`${r.status()} ${r.url()}`);});
  await page.setViewportSize(viewport);
  await page.goto('/');
  const layout=await page.evaluate(()=>{
   const clippedCols=[...document.querySelectorAll('.matrix-col')].filter(el=>el.scrollHeight>el.clientHeight+1).map(el=>el.textContent.trim());
   return {overflow:document.documentElement.scrollWidth-window.innerWidth,clippedCols};
  });
  expect(layout.overflow).toBeLessThanOrEqual(0);
  expect(layout.clippedCols).toEqual([]);
  await page.goto('/reference.html');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(0);
  expect(pageErrors).toEqual([]);
  expect(consoleIssues).toEqual([]);
  expect(failedRequests).toEqual([]);
  page.removeAllListeners('pageerror');
  page.removeAllListeners('console');
  page.removeAllListeners('response');
 }
});
