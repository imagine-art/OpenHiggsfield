// Review original standalone effect pages from a production build.
// No provider is contacted. Output here is the brief for the user's own model.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {EFFECTS} from '../packages/catalog/src/data/effects.ts';
import {checkBrowser,root} from './check-browser.mjs';

const output=join(root,'docs/effect-pages');
const digest=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
const source=await Promise.all(['apps/web/src/features/effects/index.tsx','apps/web/src/features/effects/effects.css',
  'packages/catalog/src/data/effects.ts','docs/local-runs/image.png'].map(path=>digest(join(root,path))));
const [mode,count]=process.argv.slice(2);
const examples=EFFECTS.slice(0,count?Number(count):undefined);
const pathFor=(id,width)=>join(output,id+'-'+width+'.jpg');
const proof=join(output,'measurements.json');
if(mode==='--run'){
  const rows=[];
  await mkdir(output,{recursive:true});
  await checkBrowser(async({page,width,mobile,goto,button,capture})=>{
    const dialog=page.locator('dialog:has(.effect-form)');
    for(const effect of examples) {
      const {id,asks}=effect;
      console.log(width,id);
      await goto('#/effects/examples/'+id);
      const example=page.locator('[data-example="'+id+'"]');
      await example.waitFor();
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(await example.locator('h1').innerText().then(x=>x.toLowerCase()),effect.name.toLowerCase());
      await page.evaluate(()=>window.scrollTo(0,0));
      const box=await example.evaluate(el=>['.effect-intro','.effect-back','h1','p','.effect-actions button:first-child',
        '.effect-actions button:last-child','.effect-suggestions a'].map(selector=>{
          const r=el.querySelector(selector).getBoundingClientRect();
          return [r.x,r.y,r.width,r.height].map(Math.round);
        }));
      const [hero,back,h1,copy,primary,secondary,card]=box;
      assert.deepEqual(hero.slice(0,3),[0,52,width]);
      assert.deepEqual(back,[mobile?16:32,mobile?92:112,81,32]);
      assert.deepEqual(h1.slice(0,2),[back[0],mobile?148:168]);
      assert(h1[3]>0&&h1[3]%(mobile?56:72)===0);
      assert.equal(copy[1],h1[1]+h1[3]+12);
      assert.deepEqual(primary,[back[0],copy[1]+copy[3]+24,140,48]);
      assert.deepEqual(secondary,[back[0]+156,primary[1],184,48]);
      assert.deepEqual(card.slice(0,3),[mobile?8:19,primary[1]+48+(mobile?40:60),mobile?181:271]);
      await capture(id);
      const file=pathFor(id,width);
      await page.screenshot({path:file,quality:78,animations:'disabled'});
      await button('View prompt').click();
      assert.equal((await page.locator('dialog .effect-copy').innerText()).trim(),effect.prompt.replaceAll('{text}','['+(asks??'your text')+']').trim());
      await page.keyboard.press('Escape');
      await button('Try this effect').click();
      await dialog.waitFor();
      if(await dialog.getByText('Clear inputs',{exact:true}).count())await button('Clear inputs').click();
      const submit=dialog.locator('.generate');
      assert(await submit.isDisabled());
      await dialog.locator('button.slot-ask').first().click();
      await page.locator('input[type=file]').last().setInputFiles(join(root,'docs/local-runs/image.png'));
      await button('Change Your picture').waitFor();
      const answer='a brass kettle in sunlight';
      if(asks){
        assert(await submit.isDisabled());
        await page.getByLabel(asks,{exact:true}).fill(answer);
      }
      const save=button('Save brief');
      await page.locator('dialog .effect-form .generate:enabled').waitFor();
      const download=page.waitForEvent('download');
      await save.click();
      const brief=JSON.parse(await readFile(await (await download).path(),'utf8'));
      assert.equal(brief.title,effect.name);
      assert.equal(brief.prompt,effect.prompt.replaceAll('{text}',answer));
      assert.equal(brief.asset,'image.png');
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      await button('Try this effect').click();
      await button('Change Your picture').waitFor();
      if(asks)assert.equal(await page.getByLabel(asks,{exact:true}).inputValue(),answer);
      await button('Clear inputs').click();
      assert(await submit.isDisabled());
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      rows.push({id,width,box,sha:await digest(file),answer:Boolean(asks)});
    }
  });
  assert.equal(rows.length,examples.length*2);
  if(!count)await writeFile(proof,JSON.stringify({source,rows},null,2)+'\n');
}
if(!count){
  const saved=JSON.parse(await readFile(proof,'utf8'));
  assert.deepEqual(saved.source,source);
  assert.equal(saved.rows.length,EFFECTS.length*2);
  for(const effect of EFFECTS)for(const width of [1440,390]){
    const row=saved.rows.find(r=>r.id===effect.id&&r.width===width);
    assert(row && row.answer===Boolean(effect.asks));
    assert.equal(row.sha,await digest(pathFor(effect.id,width)));
  }
  console.log(EFFECTS.length,'effect briefs, form states and layout checks at two sizes');
}
