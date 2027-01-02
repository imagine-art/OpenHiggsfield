// Deferred browser run against a production build. The model route stops at
// setup. The local route decodes the actual frame and video downloads.
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';

const photo=join(root,'docs/local-runs/image.png');
await checkBrowser(async({page,width,goto,button,link,capture})=>{
  const loadFile=async()=>page.locator('dialog[open] input[type=file]').last().setInputFiles(photo);
  const download=async name=>{
    const event=page.waitForEvent('download',{timeout:90000});
    await button(name).click();
    return readFile(await (await event).path());
  };
  await goto('#/effects');
  await button('Trending').click();
  const search=page.getByLabel('Search effects');
  await search.fill('no-such-effect');
  await button('Clear filters').click();
  assert.equal(await search.inputValue(),'');
  await search.fill('outfit');
  await capture('effects-gallery');
  await page.locator('.masonry .effect').filter({hasText:'Outfit Spin'}).click();
  const form=page.locator('.effect-form');
  await form.waitFor();
  assert.equal(await page.locator('main a[href*="effects/examples"]').count(),0);
  const make=form.locator('.generate');
  assert(await make.isDisabled());
  await form.locator('.slot-ask').first().click();
  await loadFile();
  await button('Change Your picture').waitFor();
  assert(await make.isDisabled());
  await page.getByLabel('New outfit').fill('a saffron coat');
  await form.getByLabel('Extra direction (optional)').fill('Finish on the original pose.');
  assert(await make.isEnabled());
  await make.click();
  const setup=page.getByRole('dialog',{name:/^Connect |^Set up generation$/});
  await setup.waitFor();
  await page.keyboard.press('Escape');
  await setup.waitFor({state:'detached'});
  await link('Full page').click();
  await page.locator('.effect-workshop').waitFor();
  assert.equal(await page.getByLabel('New outfit').inputValue(),'a saffron coat');
  const brief=JSON.parse((await download('Save brief')).toString());
  assert.equal(brief.asset,'image.png');
  assert.match(brief.prompt,/a saffron coat/);
  assert.match(brief.prompt,/Finish on the original pose\.$/);
  assert.equal(brief.title,'Outfit Spin');
  assert(brief.model && brief.provider);
  await capture('effects-brief');
  await link('Edit colour and motion without a model').click();
  const studio=page.locator('.look-studio');
  await studio.getByText('image.png',{exact:true}).waitFor();
  const rendered=async frame=>{
    const canvas=studio.locator('canvas[data-frame="'+frame+'"]');
    await canvas.waitFor({timeout:20000});
    return canvas.evaluate(el=>el.toDataURL());
  };
  const original=await rendered('cotton-sky/50/85');
  await studio.getByRole('link',{name:'Pencil shadows',exact:true}).click();
  const styled=await rendered('pencil-shadows/50/85');
  assert.notEqual(styled,original);
  await button('Undo').click();
  assert.equal(await rendered('cotton-sky/50/85'),original);
  await button('Redo').click();
  assert.equal(await rendered('pencil-shadows/50/85'),styled);
  await studio.getByRole('slider',{name:/Strength/}).press('End');
  await studio.getByRole('slider',{name:/Preview time/}).press('Home');
  await studio.getByRole('slider',{name:/Clip length/}).press('Home');
  const before=await rendered('pencil-shadows/1/100');
  assert.notEqual(before,styled);
  await button('Save draft').click();
  await studio.getByText('Draft saved in this browser.').waitFor();
  await goto('#/effects');
  await link('Mix a look').click();
  await studio.waitFor();
  await page.reload();
  await button('Reopen draft').click();
  assert.equal(await rendered('pencil-shadows/1/100'),before);
  assert.equal(await studio.getByRole('slider',{name:/Clip length/}).inputValue(),'1');
  await capture('effects-reopened');
  const still=await download('Save preview frame');
  assert.equal(still.toString('base64'),before.split(',')[1]);
  const movie=await download('Export video');
  assert(movie.length>1000);
  const decoded=await page.evaluate(async data=>{
    const movie=document.createElement('video');
    movie.muted=true;
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]));
    try {
      await new Promise((resolve,reject)=>{
        movie.onerror=()=>reject(Error('Export did not decode'));
        movie.onloadedmetadata=()=>{movie.currentTime=0.5;};
        movie.onseeked=resolve;
        movie.src=url;
      });
      const small=document.createElement('canvas');
      small.width=small.height=32;
      const g=small.getContext('2d');
      g.drawImage(movie,0,0,32,32);
      const pixels=g.getImageData(0,0,32,32).data;
      let chroma=0,minimum=255,maximum=0;
      for(let i=0;i<pixels.length;i+=4){
        chroma+=Math.abs(pixels[i]-pixels[i+1])+Math.abs(pixels[i]-pixels[i+2]);
        minimum=Math.min(minimum,pixels[i]);
        maximum=Math.max(maximum,pixels[i]);
      }
      return {duration:movie.duration,ratio:movie.videoWidth/movie.videoHeight,contrast:maximum-minimum,chroma:chroma/1024};
    } finally { URL.revokeObjectURL(url); }
  },movie.toString('base64'));
  assert.equal(decoded.ratio,1);
  assert(Math.abs(decoded.duration-1)<0.15);
  assert(decoded.contrast>12 && decoded.chroma<10,'The saved movie should show the black-and-white effect');
  await button('Open on timeline').click();
  await page.waitForFunction(()=>location.hash.includes('tool=moments'));
  const name=page.getByRole('textbox',{name:'Name',exact:true});
  await name.waitFor();
  assert.equal(await name.inputValue(),'Pencil shadows');
  await capture('effects-timeline');
  console.log(width,'model brief, setup, local history, reopened PNG, decoded clip and editable timeline');
});
