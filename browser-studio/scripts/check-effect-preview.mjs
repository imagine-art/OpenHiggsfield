import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {checkBrowser} from './check-browser.mjs';

const hash = async name => createHash('sha256').update(await readFile(name)).digest('hex');
const dir='docs/effect-previews/';
const source='docs/local-runs/image.png';
const files=['look-studio.tsx','looks.ts','look-studio.css'];
const stamps=await Promise.all([source,'apps/web/public/reel/amber-dunes.jpg','apps/web/src/shell/app.tsx',...files.map(name=>'apps/web/src/features/effects/'+name)].map(hash));
const proof=dir+'review.json';
const filename=(key,width)=>dir+key+'-'+width+'.jpg';
const [option]=process.argv.slice(2);
if(option==='--run'){
  const rows=[],covers=[];
  await mkdir(dir,{recursive:true});
  await checkBrowser(async({page,width,goto,button,route,capture})=>{
    await goto('#/effects/looks');
    const screen=page.locator('.look-studio');
    const links=screen.getByRole('navigation',{name:'Available looks'}).getByRole('link');
    await links.first().waitFor();
    const choices=await links.evaluateAll(els=>els.map(a=>({url:a.hash,title:a.innerText.trim()})));
    assert.equal(choices.length,33);
    const add=button('Add picture');
    const open=button('Open on timeline');
    const preview=screen.locator('canvas');
    const rendered=async()=>{
      try {
        await page.waitForFunction(()=>document.querySelector('.look-studio [role=alert]') ||
          (document.querySelector('.look-strip button.btn-lime:enabled') && !document.querySelector('.look-studio [role=status]')),null,{timeout:22000});
        assert.equal(await screen.locator('[role=alert]').count(),0);
        assert(await open.isEnabled());
      } catch(e) {
        console.error('Preview',width,(await screen.innerText()).slice(0,390));
        await page.screenshot({path:dir+'error.png'});
        throw e;
      }
    };
    for(const {url,title} of choices){
      const id=url.split('/').pop();
      await goto(url);
      const cover=page.locator('.look-cover[data-look="'+id+'"]');
      await cover.locator('canvas:visible').waitFor();
      assert.equal(await cover.locator('h1').textContent(),title);
      await capture('cover-'+id);
      const {boxes,pixels}=await cover.evaluate(async el=>{
        const boxes=['h1',':scope > p',':scope > a'].map(selector=>{
          const b=el.querySelector(selector).getBoundingClientRect();
          return [b.x,b.y,b.width,b.height].map(Math.round);
        });
        const sample=el.querySelector('canvas');
        const blob=await new Promise(resolve=>sample.toBlob(resolve));
        const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
        return {boxes,pixels:[...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('')};
      });
      assert.deepEqual(boxes,width===1440?[[16,100,1408,80],[16,196,896,28],[16,256,130,48]]:
        [[16,68,358,36],[16,112,358,20],[16,140,110,48]]);
      const shot=filename('cover-'+id,width);
      await page.screenshot({path:shot,quality:80,animations:'disabled'});
      covers.push({id,width,boxes,pixels,sha:await hash(shot)});
      await cover.getByRole('link',{name:'Use look'}).click();
      await route(url+'?view=edit');
      await screen.getByRole('heading',{name:title,exact:true}).waitFor();
      await add.waitFor();
      await button('Add clip').waitFor();
      assert(await open.isDisabled());
    }
    await goto('#/effects/looks');
    for(const {url,title} of choices){
      const id=url.split('/').pop();
      assert(/^[a-z-]+$/.test(id));
      await screen.getByRole('link',{name:title,exact:true}).click();
      await route(url);
      if(url===choices[0].url){
        await page.locator('.look-cover a').click();
        await route(url+'?view=edit');
      }
      await page.waitForFunction(title=>document.querySelector('.look-strip h2')?.textContent===title,title);
      await screen.getByRole('heading',{name:title,exact:true}).waitFor();
      if(url!==choices[0].url)assert.equal(await preview.evaluate(canvas=>canvas.hidden),false,'Switching looks lost the selected media');
      if(await preview.evaluate(canvas=>canvas.hidden)){
        await add.click();
        await page.getByRole('dialog').locator('input[type=file]').setInputFiles(source);
      }
      await rendered();
      await page.evaluate(()=>document.fonts.ready);
      const pixels=await preview.evaluate(async canvas=>{
        if(canvas.width!==768||canvas.height!==768)throw Error('Incorrect source size');
        const blob=await new Promise(resolve=>canvas.toBlob(resolve));
        const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
        return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      });
      await preview.evaluate(el=>el.scrollIntoView({block:'center'}));
      await capture('preview-'+id);
      const image=filename(id,width);
      await page.screenshot({path:image,animations:'disabled',quality:78});
      rows.push({id,width,title,pixels,sha:await hash(image)});
    }
    assert.equal(new Set(rows.filter(r=>r.width===width).map(r=>r.pixels)).size,33);
    const strength=screen.getByRole('slider',{name:/Strength/});
    await strength.press('Home');
    await rendered();
    assert.equal(await strength.inputValue(),'1');
    await strength.press('End');
    await rendered();
    assert.equal(await strength.inputValue(),'100');
    await open.click();
    await page.waitForFunction(()=>location.hash.includes('tool=moments'));
    const title=page.getByRole('textbox',{name:'Name',exact:true});
    await title.waitFor();
    assert.equal(await title.inputValue(),choices.at(-1).title);
    const link=await page.evaluate(()=>location.hash);
    await page.reload();
    await route(link);
    await title.waitFor();
    assert.equal(await title.inputValue(),choices.at(-1).title);
    await page.locator('.track-picture .clip').first().waitFor();
    await capture('moments-reopened');
    await page.screenshot({path:filename('timeline',width),quality:78});
    rows.push({id:'timeline',width,sha:await hash(filename('timeline',width)),reopened:true});
  });
  await writeFile(proof,JSON.stringify({rows,covers,stamps},null,2)+'\n');
}
const data=JSON.parse(await readFile(proof,'utf8'));
assert.deepEqual(data.stamps,stamps);
for(const width of [390,1440]){
  const selected=data.rows.filter(r=>r.width===width);
  assert.equal(selected.length,34);
  assert(selected.find(i=>i.id==='timeline')?.reopened);
  const looks=selected.filter(i=>i.id!=='timeline');
  assert.equal(new Set(looks.map(l=>l.pixels)).size,33);
  assert.equal(new Set(looks.map(l=>l.id)).size,33);
  const intros=data.covers.filter(r=>r.width===width);
  assert.equal(new Set(intros.map(r=>r.pixels)).size,33);
  assert.deepEqual(intros.map(r=>r.id),looks.map(r=>r.id));
  for(const r of intros)assert.equal(await hash(filename('cover-'+r.id,width)),r.sha);
  for(const r of selected)assert.equal(await hash(filename(r.id,width)),r.sha);
}
console.log('33 distinct full-resolution previews per width and both reopened timelines verified.');
