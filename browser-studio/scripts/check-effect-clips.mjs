// Production subpath, using the original locally rendered motion preview.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {checkBrowser} from './check-browser.mjs';

const dir='docs/effect-previews/';
const clip='apps/web/public/reel/amber-dunes.mp4';
const hash=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
const stamp=await Promise.all([clip,dir+'review.json','apps/web/src/kit/edit-renderer/effects.ts'].map(hash));
const [mode]=process.argv.slice(2);
const expected=JSON.parse(await readFile(dir+'review.json','utf8'));
const file=dir+'clips.json';
if(mode==='--run'){
  const outputs=[];
  await checkBrowser(async({width,page,goto,button,route,capture})=>{
    await goto('#/effects/looks');
    const screen=page.locator('.look-studio');
    const add=button('Add clip');
    await add.click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(clip);
    const active=screen.locator('.look-strip button.btn-lime:enabled');
    const preview=screen.locator('canvas:visible');
    async function read(){
      await page.waitForFunction(()=>{
        const id=document.querySelector('.look-studio [aria-current=page]')?.hash?.split('/').pop();
        const [amount,time]=Array.from(document.querySelectorAll('.look-strip input[type=range]'),el=>el.value);
        return document.querySelector('.look-display canvas')?.dataset.frame===id+'/'+time+'/'+amount;
      },null,{timeout:20000});
      await active.waitFor({timeout:20000});
      const pixels=await preview.evaluate(async c=>{
        const bytes=await (await new Promise(resolve=>c.toBlob(resolve))).arrayBuffer();
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        return {w:c.width,h:c.height,frame:[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('')};
      });
      assert(pixels.w>=320&&pixels.h>=180);
      assert.equal(await screen.locator('[role=alert]').count(),0);
      return pixels;
    }
    const first=await read();
    const position=screen.getByRole('slider',{name:/Preview time/});
    await position.press('Home');
    assert.equal(await position.inputValue(),'1');
    assert.notEqual((await read()).frame,first.frame);
    await position.press('End');
    assert.equal(await position.inputValue(),'99');
    const looks=expected.rows.filter(row=>row.width===width&&row.title);
    for(const look of looks){
      await screen.getByRole('link',{name:look.title,exact:true}).click();
      await route('#/effects/looks/'+look.id);
      await screen.getByRole('heading',{name:look.title,exact:true}).waitFor();
      assert.equal(await position.inputValue(),'99');
      outputs.push({width,id:look.id,...await read()});
    }
    await capture('clip-preview');
    await button('Open on timeline').click();
    await page.waitForFunction(()=>location.hash.includes('tool=moments'));
    const link=await page.evaluate(()=>location.hash);
    const name=page.getByRole('textbox',{name:'Name',exact:true});
    await name.waitFor();
    assert.equal(await name.inputValue(),looks.at(-1).title);
    await page.reload();
    await route(link);
    await name.waitFor();
    assert.equal(await name.inputValue(),looks.at(-1).title);
    await page.locator('.track-picture .clip').first().waitFor();
    await capture('clip-reopened');
  });
  await writeFile(file,JSON.stringify({stamp,outputs},null,2)+'\n');
}
const data=JSON.parse(await readFile(file,'utf8'));
assert.deepEqual(data.stamp,stamp);
for(const width of [1440,390]){
  const rows=data.outputs.filter(r=>r.width===width);
  assert.equal(new Set(rows.map(r=>r.frame)).size,33);
  assert.deepEqual(rows.map(r=>r.id),expected.covers.filter(r=>r.width===width).map(r=>r.id));
}
console.log('Both widths verified 33 clip styles, scrubbing, retained input and timeline reopen.');
