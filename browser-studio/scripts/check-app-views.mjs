// Run "npm run build" first. This checks the real form and file handoff without dispatching a job.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {unzipSync} from 'fflate';
import decoder from '@pdf-lib/upng';
import {readFile} from 'node:fs/promises';
import {checkBrowser,root} from './check-browser.mjs';
import {sourceId,screenId} from './check-app-views-proof.mjs';
import {APPS,fillPrompt} from '../packages/catalog/src/apps.ts';
import {recipes as allRecipes} from '../apps/web/src/features/apps/recipes.ts';
// The local cutout has a dedicated comparison tool and is exercised by check-cutout.mjs.
const recipes=allRecipes.filter(app=>app.id!=='image-background-remover');

const [group='--native',...extra] = process.argv.slice(2);
assert.equal(extra.length,0);
const apps=[...APPS,...recipes];
const selected=group==='--native'?APPS:group==='--recipes'?recipes:group==='--all'?apps:apps.filter(a=>group==='--app='+a.id);
assert.ok(selected.length,'Choose --all, --native, --recipes or --app=slug');
const source=await sourceId();
const examples=new Set(['headshot','3d-render','face-swap','recast','asmr-add-on','skin-enhancer','soundscape','video-background-remover','ai-stylist','angles','meme-generator','billboard','talking','virality-predictor']);
const files={image:join(root,'apps/web/public/reel/amber-dunes.jpg'),video:join(root,'apps/web/public/reel/after-hours.mp4'),audio:join(root,'docs/local-runs/speech.wav')};
await checkBrowser(async({page,goto,width,button,route,capture,write})=>{
  const base='#/apps/';
  if(group==='--recipes'||group==='--all'){
    await goto('#/apps');
    const more=page.locator('.additional-tools');
    await more.locator('summary').click();
    assert.equal(await more.locator('a').count(),allRecipes.length);
    const search=more.getByRole('searchbox');
    await search.fill('not-a-real-layout-884');
    await more.getByRole('button').click();
    await search.fill(recipes[0].name);
    await more.locator('a[href="#/apps/'+recipes[0].id+'"]').click();
    await route(base+recipes[0].id);
    await page.locator('[data-tool="'+recipes[0].id+'"] a.app-back').click();
    await route('#/apps');
  }
  await goto(base+selected[0].id);
  for(const app of selected) {
    const hash=base+app.id;
    await page.evaluate(next=>{location.hash=next;scrollTo(0,0)},hash);
    await route(hash);
    const view=page.locator('[data-tool="'+app.id+'"]');
    await view.waitFor();
    assert.equal(await view.getAttribute('data-output'),app.output);
    assert.equal(await view.locator('h1>span').textContent(),app.name);
    await page.evaluate(()=>document.fonts.ready);
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    const initial=await view.evaluate(el=>['h1','.app-split','.app-media','.app-art','.generate'].map(selector=>{
      const e=el.querySelector(selector),r=e?.getBoundingClientRect();
      return [selector,...r?[r.x,r.y,r.width,r.height,parseFloat(getComputedStyle(e).fontSize)].map(Math.round):[]];
    }));
    if(!process.env.STUDIO_SCREEN_DIR){
      const saved=JSON.parse(await readFile(join(root,'docs/app-views',app.id+'-'+width+'.json'),'utf8'));
      assert.equal(saved.source,source,app.id+' proof is from a different build');
      for(const key of [0,3,4]){
        const expected=saved.initial[key];
        const actual=initial[key];
        assert.equal(actual.length,expected.length);
        assert.equal(actual[0],expected[0]);
        for(let i=1;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[i])<=3,
          app.id+' '+width+' layout changed for '+expected[0]+' from '+expected.slice(1)+' to '+actual.slice(1));
      }
    }
    const cover=await view.locator('.app-art canvas').evaluate(async el=>{
      const url=getComputedStyle(el).backgroundImage.match(/^url\("([^"]+)"\)$/)?.[1];
      if(!url||new URL(url).origin!==location.origin)return null;
      const img=new Image();img.src=url;await img.decode();
      return img.naturalWidth&&img.naturalHeight?new URL(url).pathname.split('/').at(-1):null;
    });
    assert.ok(cover);
    if(await view.getAttribute('data-direct')==='yes'){
      const visible=await view.locator('.app-begin').evaluate(el=>{
        const color=getComputedStyle(el).backgroundColor;
        return color!==getComputedStyle(el.querySelector('.slot-ask')).color&&!color.startsWith('rgba(');
      });
      assert.ok(visible,'The first file action needs an opaque background');
    }
    await capture(app.id);
    const picture=process.env.STUDIO_SCREEN_DIR?await screenId(app.id,width):undefined;
    const media=app.inputs.filter(i=>files[i.type]);
    if(['plushies','figurine','expand','expand-image'].includes(app.id)){
      await button('Use sample').click();
      await view.locator('img[alt="Studio figure.jpg"]').waitFor();
      await button('Clear inputs').click();
      await view.getByRole('button',{name:'Use sample'}).waitFor();
    }
    assert.equal(await view.locator('.app-media .slot').count(),media.length);
    const answers={};
    for(const i of app.inputs) {
      if(files[i.type]){
        if(i===media[0]&&await view.locator('.app-begin').count())await view.locator('.app-begin').click();
        else await view.locator('button.slot-ask').filter({has:page.getByText(i.label,{exact:true})}).click();
        const file=page.locator('input[type=file]').last();
        assert.ok((await file.getAttribute('accept')).startsWith(i.type+'/'));
        await file.setInputFiles(files[i.type]);
        await button('Change '+i.label).waitFor();
      }else if(i.type==='choice') {
        const choices=view.locator('fieldset.choices').filter({has:page.locator('legend').filter({hasText:i.label})});
        assert.equal(await choices.locator('button').count(),i.options.length);
        await choices.locator('button').last().click();
        assert.equal(await choices.locator('button').last().getAttribute('aria-pressed'),'true');
        answers[i.id]=i.options.at(-1);
      }else if(i.type==='text'){
        answers[i.id]='Cobalt sunrise';
        await view.getByRole('textbox',{name:i.label,exact:true}).fill(answers[i.id]);
      }
    }
    let sequence;
    if(app.id==='video-background-remover'){
      const key=view.locator('.color-key');
      await key.locator('canvas').waitFor();
      const start=key.getByRole('spinbutton');
      await start.fill('999');
      await button('Prepare transparent frames').click();
      await key.getByRole('alert').filter({hasText:'Set a start time'}).waitFor();
      await start.fill('0');
      await button('Prepare transparent frames').click();
      const save=key.getByRole('link',{name:'Save transparent frames'});
      const [download]=await Promise.all([page.waitForEvent('download'),save.click()]);
      const zip=unzipSync(await readFile(await download.path()));
      sequence=JSON.parse(new TextDecoder().decode(zip['sequence.json']));
      assert.deepEqual([sequence.fps,sequence.start,sequence.seconds],[8,0,1]);
      assert.equal(sequence.times.length,8);
      assert.equal(Object.keys(zip).length,9);
      const png=decoder.default??decoder;
      for(const [i,pixels] of sequence.removed.entries()){
        const entry=zip['frame-'+String(i+1).padStart(3,'0')+'.png'];
        const frame=png.decode(Uint8Array.from(entry).buffer);
        assert.deepEqual([frame.width,frame.height],[sequence.width,sequence.height]);
        const bytes=new Uint8Array(png.toRGBA8(frame)[0]);
        let count=0;
        for(let i=3;i<bytes.length;i+=4)if(!bytes[i])count++;
        assert.equal(count,pixels);
      }
      assert.ok(sequence.removed[0]>0&&sequence.removed[0]<sequence.width*sequence.height);
      await key.getByRole('slider').press('ArrowRight');
      await save.waitFor({state:'detached'});
    }
    let opening;
    if(app.id==='virality-predictor'){
      await button('Measure this clip').click();
      const result=view.getByRole('link',{name:'Save opening report'});
      const [report]=await Promise.all([page.waitForEvent('download'),result.click()]);
      opening=JSON.parse(await readFile(await report.path(),'utf8'));
      assert.ok(opening.samples.length>=3&&opening.width>0&&opening.height>0);
      assert.ok(opening.samples.some(s=>s.change>0));
      assert.equal(opening.samples[0].change,0);
      assert.ok(opening.seconds>0&&opening.seconds<=3);
      assert.doesNotMatch(JSON.stringify(opening),/blob:|base64,|after-hours/);
    }
    const prompt=fillPrompt(app.prompt,answers);
    assert.doesNotMatch(prompt,/\{\w+\}/);
    const review=view.locator('.app-review');
    await review.locator('summary').click();
    assert.equal(await review.locator('.app-instruction').textContent(),prompt);
    const download=review.getByRole('link',{name:'Save brief'});
    const href=await download.getAttribute('href');
    const data=JSON.parse(decodeURIComponent(href.split(',')[1]));
    assert.deepEqual([data.app,data.output,data.prompt],[app.id,app.output,prompt]);
    assert.deepEqual(data.inputs.map(i=>[i.label,i.kind,i.selected]),media.map(i=>[i.label,i.type,true]));
    assert.doesNotMatch(JSON.stringify(data),/blob:|base64,|amber-dunes\.jpg|after-hours\.mp4/);
    if(app===selected[0]) {
      const [file]=await Promise.all([page.waitForEvent('download'),download.click()]);
      assert.deepEqual(JSON.parse(await readFile(await file.path(),'utf8')),data);
    }
    const controls=app.inputs.filter(i=>!files[i.type]).map(i=>({label:i.label,type:i.type,value:answers[i.id]}));
    if(!data.model)await view.getByRole('link',{name:'Open sources'}).waitFor();
    else assert.ok((await view.locator('[aria-label^="Model:"]').count())>0);
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.evaluate(()=>document.fonts.ready);
    const illustrated=await view.locator('.app-art canvas').evaluate(c=>c.clientWidth>0&&c.clientHeight>0&&getComputedStyle(c).backgroundImage!=='none');
    assert.ok(illustrated);
    const metrics=await view.evaluate(el=>['h1','.app-split','.app-media','.app-art','.generate'].map(selector=>{
      const r=el.querySelector(selector)?.getBoundingClientRect();return [selector,...r?[r.x,r.y,r.width,r.height].map(Math.round):[]];
    }));
    let loaded;
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if(examples.has(app.id)){
      if(sequence)await view.locator('.color-key').evaluate(el=>el.scrollIntoView({block:'center'}));
      if(opening)await view.locator('.opening-result').evaluate(el=>el.scrollIntoView({block:'center'}));
      await capture(app.id+'-loaded');
      if(process.env.STUDIO_SCREEN_DIR)loaded=await screenId(app.id+'-loaded',width);
    }
    await button('Clear inputs').click();
    assert.equal(await view.locator('.app-media .slot-ask').count(),media.length);
    await write(app.id,{width,route:hash,source,picture,loaded,opening,sequence,cover,initial,metrics,controls,illustrated,setup:!data.model,cleared:true,...data,verified:'file inputs, fields, output and source handoff without generation'});
    console.log(width,app.id,data.model?.name||'source setup',data.inputs.length,app.output);
  }
});
