// Build first. No requests to remote providers or model inference.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {checkBrowser, root} from './check-browser.mjs';
import { APPS } from '../packages/catalog/src/apps.ts';
import { EFFECTS } from '../packages/catalog/src/data/effects.ts';

const files={image:join(root,'apps/web/public/reel/amber-dunes.jpg'),
  video:join(root,'apps/web/public/reel/after-hours.mp4'),audio:join(root,'docs/local-runs/speech.wav')};

await checkBrowser(async({page,goto,width,button,link,capture,write,route})=>{
  const slot=label=>page.locator('button.slot-ask').filter({has:page.getByText(label,{exact:true})});
  const fill=async (label,type='image')=>{
    await slot(label).click();
    const file=page.locator('input[type=file]').last();
    assert.ok((await file.getAttribute('accept')).startsWith(type+'/'));
    await file.setInputFiles(files[type]);
    await button('Change '+label).waitFor();
  };
  const search=page.getByLabel('Search',{exact:true}).and(page.locator('main input'));
  await goto('#/apps');
  await search.fill('picture');
  await button('Professional').click();
  await route('#/apps/camera-motion?q=picture');
  await page.locator('.app-filters [aria-pressed=true]').filter({hasText:'Professional'}).waitFor();
  const filtered=page.url();
  const matches=APPS.filter(a=>a.group==='Professional'&&(a.name+' '+a.about).toLowerCase().includes('picture'));
  const ids=await page.locator('.app-directory section a[href*="/apps/"]').evaluateAll(els=>els.map(a=>a.hash.split('?')[0].slice(7)));
  assert.deepEqual(ids.sort(),matches.map(a=>a.id).sort());
  await capture('apps-filtered');
  const sketch=page.locator('a[href^="#/apps/sketch"]').first();
  await sketch.click();
  await fill('Your drawing');
  await page.getByLabel('What is it?').fill('An observatory above a fogbank');
  await button('comic ink').click();
  await capture('app-inputs');
  await page.goBack();
  await search.waitFor();
  assert.equal(page.url(),filtered);
  assert.equal(await search.inputValue(),'picture');
  assert.equal(await button('Professional').getAttribute('aria-pressed'),'true');
  await sketch.click();
  await button('Change Your drawing').waitFor();
  assert.equal(await page.getByLabel('What is it?').inputValue(),'An observatory above a fogbank');
  assert.equal(await button('comic ink').getAttribute('aria-pressed'),'true');
  await link('All apps').click();
  await search.waitFor();
  assert.equal(page.url(),filtered);
  await search.fill('nothing matches this');
  await page.getByText('Nothing found').waitFor();
  await search.fill('');
  await page.locator('a[href^="#/apps/sketch"]').first().click();
  await button('Clear inputs').click();
  await slot('Your drawing').waitFor();
  assert.equal(await page.getByLabel('What is it?').inputValue(),'A lighthouse in a storm');

  await goto('#/effects');
  const effects=page.getByLabel('Search effects');
  await effects.fill('outfit');
  await button('Trending').click();
  const effect=page.locator('.effect').filter({hasText:'Outfit Spin'});
  await effect.getByText('Outfit Spin',{exact:true}).waitFor();
  await capture('effects-filtered');
  await effect.click();
  const dialog=page.locator('dialog.effect-dialog, dialog:has(.effect-form)');
  const generate=dialog.locator('.generate');
  await generate.waitFor();
  assert.ok(await generate.isDisabled());
  await fill('Your picture');
  assert.ok(await generate.isDisabled());
  await page.getByLabel('New outfit').fill('a rust red coat');
  assert.equal(await generate.isDisabled(),false);
  await page.getByText('See the prompt').click();
  assert.match(await dialog.innerText(),/a rust red coat/);
  await capture('effect-inputs');
  await page.goBack();
  await dialog.waitFor({state:'detached'});
  assert.equal(await effects.inputValue(),'outfit');
  assert.equal(await button('Trending').getAttribute('aria-pressed'),'true');
  await effect.click();
  await button('Change Your picture').waitFor();
  assert.equal(await page.getByLabel('New outfit').inputValue(),'a rust red coat');
  await button('Clear inputs').click();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await effects.inputValue(),'outfit');

  // Each card must offer all and only its declared inputs.
  const reports=[];
  for(const app of APPS) {
    const hash='#/apps/'+app.id;
    await page.evaluate(hash=>location.hash=hash,hash);
    await route(hash);
    await page.locator('.app-page h1').filter({hasText:app.name}).waitFor();
    const slots=app.inputs.filter(i=>files[i.type]);
    assert.equal(await page.locator('.app-media .slot').count(),slots.length,app.id);
    for(const i of slots)await fill(i.label,i.type);
    for(const i of app.inputs){
      if(i.type==='choice') {
        const options=page.locator('fieldset.choices').filter({has:page.locator('legend').filter({hasText:i.label})});
        assert.equal(await options.locator('button').count(),i.options.length);
        await options.locator('button').last().click();
      } else if(i.type==='text') await page.getByLabel(i.label,{exact:true}).fill('Amber dunes in the early morning');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,app.id+' overflowed');
    const model=await page.locator('.app-split [aria-label^="Model:"]').first().getAttribute('aria-label',{timeout:250}).catch(()=>null);
    if(app.output==='audio')assert.doesNotMatch(model||'',/Kokoro/);
    const controls=app.inputs.filter(i=>!files[i.type]).map(i=>({
      name:i.label,kind:i.type,options:i.options,initial:i.initial,
    }));
    reports.push({app:app.id,slots:slots.map(s=>s.label+' ('+s.type+')'),fields:app.inputs.length,
      controls,output:app.output,aspect:app.aspect,seconds:app.seconds,model,
      preview:'apps/web/public/reel/'+app.id+'.jpg'});
  }
  await write('forms',{apps:reports.length,effects:EFFECTS.length,matched:ids,reopened:['sketch','outfit-switch'],forms:reports});
  console.log(width,'checked',reports.length,'app forms and app/effect retention');
});
