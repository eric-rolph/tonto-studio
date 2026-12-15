import {test,expect} from '@playwright/test';

async function loadTake(page){
  await page.goto('/');
  await expect(page.locator('#recovery-status')).toContainText('ready');
  await page.evaluate(()=>{
    const wet=new AudioBuffer({length:96000,sampleRate:48000,numberOfChannels:2});
    const source=wet.getChannelData(1);
    for(let i=0;i<source.length;i++)source[i]=.4*Math.sin(i/25);
    studio.tape.takes=[{id:'sample',name:'Backing',wet,wetGain:1,dryGain:0,rate:1,offset:0}];
    studio.tape.changed();
  });
}

test('dragging and nudging tape handles updates the exact edit, mix and saved take',async({page})=>{
  await loadTake(page);
  const track=page.locator('.trim-track');
  const left=page.getByRole('slider',{name:'Backing Trim start'});
  const right=page.getByRole('slider',{name:'Backing Trim end'});
  await track.evaluate(el=>el.scrollIntoView({block:'center'}));
  const box=await track.boundingBox(),handle=await left.boundingBox();
  await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/4,handle.y+handle.height/2,{steps:6});
  await page.mouse.up();
  expect(await page.evaluate(()=>studio.tape.takes[0].trimStart)).toBeCloseTo(.5,2);
  await left.press('Home');
  await left.press('Shift+ArrowRight');
  await right.press('ArrowLeft');
  await expect(left).toHaveAttribute('aria-valuenow','0.01');
  await expect(right).toHaveAttribute('aria-valuenow','1.999');
  await expect(page.locator('#mix-region')).toContainText('1.989 s');
  await page.locator('.take-edit summary').click();
  await expect(page.getByLabel('Backing Trim in (s)')).toHaveValue('0.01');
  await expect(page.getByLabel('Backing Trim out (s)')).toHaveValue('1.999');
  await page.evaluate(()=>studio.engine.recovery.save());
  page.once('dialog',dialog=>dialog.accept());
  await page.reload();
  await expect(left).toHaveAttribute('aria-valuenow','0.01');
  await right.press('Home');
  expect(await page.evaluate(()=>{
    const t=studio.tape.takes[0];
    return (t.trimEnd-t.trimStart)*t.wet.sampleRate;
  })).toBeCloseTo(1,5);
  await page.locator('.take-edit summary').click();
  await page.getByRole('button',{name:'Reset trim & fades'}).click();
  await expect(page.locator('.trim-duration')).toHaveText('2.000 s');
});

test('tape editing remains usable on mobile and shows live effects values',async({page})=>{
  await loadTake(page);
  await page.locator('.take-edit summary').click();
  for(const width of [360,390,600,768,1000,1440]){
    await page.setViewportSize({width,height:860});
    const bounds=await page.locator('#tape').evaluate(el=>{
      const {left,right}=el.getBoundingClientRect();
      return [...el.querySelectorAll('button,input,select,summary')].filter(e=>{
        const b=e.getBoundingClientRect();
        return b.width&&(b.left<left-1||b.right>right+1);
      }).map(e=>e.id||e.className);
    });
    expect(bounds,'controls extending past deck at '+width).toEqual([]);
  }
  await page.locator('#saturation').press('Home');
  await expect(page.locator('#saturation')).toHaveAttribute('aria-valuetext','0%');
  await page.locator('[data-speed="2"]').click();
  await expect(page.locator('[data-speed="2"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#mix-region')).toContainText('1.000 s');
});

test('recording shows capture meters and local feedback without enabling a mic',async({page})=>{
  await page.goto('/');
  await page.locator('#record').click();
  await expect(page.locator('.record-levels')).toBeVisible();
  await expect(page.locator('#tape-notice')).toContainText('microphone is off');
  await page.keyboard.down('a');
  try{
    await expect.poll(()=>page.locator('.record-levels meter').first().evaluate(el=>el.value)).toBeGreaterThan(-60);
  }finally{await page.keyboard.up('a');}
  await page.locator('#record').click();
  await expect(page.locator('.record-levels')).toBeHidden();
  await expect(page.locator('#take-count')).toHaveText('1 / 8');
  await expect(page.locator('#tape-notice')).toContainText('Take 1 recorded');
});
