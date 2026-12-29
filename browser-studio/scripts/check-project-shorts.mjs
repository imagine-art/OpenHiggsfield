// Exercise the guided planners and the existing campaign variants. No provider runs.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {checkBrowser,root} from './check-browser.mjs';

const planners=[
  ['shorts-studio-intro','Shorts Studio','Three tips','About what?',5],
  ['faceless-studio-intro','Faceless Studio','Mystery','Tell me about',5],
  ['explainer-intro','Faceless Studio','Explainer','Tell me about',4],
  ['faceless-studio','Faceless Studio','Mystery','Tell me about',5],
  ['content-factory','Content Factory','Eight ideas','Topic',8],
  ['shorts-studio','Shorts Studio','Three tips','About what?',5],
];
const topic='A last train at sunrise';
const details=page=>page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{
    const open=indexedDB.open('openhiggsfield');
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const query=db.transaction('projects').objectStore('projects').getAll();
      query.onsuccess=()=>resolve(query.result);
      query.onerror=()=>reject(query.error);
    });
  }finally{db.close()}
});

await checkBrowser(async({base,page,goto,width,mobile,capture,write,button})=>{
  const blocked=[];
  await page.route('**/*',route=>{
    const r=route.request();
    if(r.url().startsWith(base)&&['GET','HEAD'].includes(r.method())&&!r.url().endsWith('.onnx'))return route.continue();
    blocked.push(r.method());
    return route.abort();
  });
  const click=async locator=>mobile?locator.tap():locator.click();
  const report={width,routes:[],variants:[],generated:false};
  for(const [slug,studio,format,field,count] of planners){
    await goto('#/'+slug);
    const form=page.locator('.studio');
    await form.locator('.stub-tag').filter({hasText:studio}).waitFor();
    await form.locator('.format[aria-pressed=true] strong').filter({hasText:format}).waitFor();
    assert.equal(await form.locator('.format[aria-pressed=true] strong').textContent(),format);
    const title=page.getByLabel(field,{exact:true});
    await title.fill(topic);
    const beats=form.locator('.beats article');
    assert.equal(await beats.count(),count);
    assert((await beats.locator('p').allTextContents()).some(text=>text.toLowerCase().includes(topic.toLowerCase())));
    await page.evaluate(()=>scrollTo(0,0));
    await capture(slug);
    const result={slug,studio,format,count};
    report.routes.push(result);
    if(slug==='faceless-studio-intro')continue; // Verify direct navigation to Explainer resets the selected preset.
    if(slug==='shorts-studio-intro')continue;
    if(slug==='shorts-studio'){
      await click(form.locator('.format').filter({hasText:'Before and after'}));
      result.selected='Before and after';
      assert.equal(await beats.count(),4);
    }
    const expected=await beats.locator('p').allTextContents();
    await click(form.locator('button.generate'));
    const film=page.getByLabel('Film title');
    await film.waitFor();
    const name=await film.inputValue();
    assert(name.includes(topic)&&name.startsWith(result.selected??format));
    await page.reload();
    await film.waitFor();
    assert.equal(await film.inputValue(),name);
    const stored=(await details(page)).find(item=>item.title===name);
    assert.equal(stored.aspect,'9:16');
    assert.deepEqual(stored.shots.map(s=>s.action),expected);
    result.reopened=true;
    result.seconds=stored.shots.reduce((n,s)=>n+s.durationSec,0);
  }
  const existing=await details(page);
  assert.equal(existing.length,4);

  await goto('#/marketing-studio');
  await page.getByLabel('Product or topic').fill(topic);
  await page.getByLabel('Opening message').fill('Follow the signal lights');
  await click(page.locator('.campaign .slot-ask'));
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/night-crossing.jpg'));
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await click(button('Shorts Studio'));
  await click(page.locator('.campaign-grid .format').filter({hasText:'Three tips'}));
  await click(button('9:16'));
  await click(button('Build 2 shot lists'));
  const variants=page.locator('.campaign a[href^="#/cinema/"]');
  await variants.nth(1).waitFor();
  await page.waitForFunction(()=>document.activeElement?.matches('.campaign a[href^="#/cinema/"]'));
  assert(await variants.evaluateAll(links=>links.every(link=>{
    const box=link.getBoundingClientRect();
    return box.top>=52 && box.bottom<=innerHeight;
  })));
  await capture('variants');
  await page.reload();
  await variants.nth(1).waitFor();
  assert.equal(await variants.count(),2);
  const all=await details(page);
  const saved=all.filter(f=>f.extras?.campaign==='shorts/three-tips');
  assert.equal(all.length,6);
  assert.deepEqual(all.filter(f=>!f.extras?.campaign),existing);
  assert.deepEqual(saved.map(f=>f.aspect).sort(),['4:5','9:16']);
  assert.notEqual(saved[0].id,saved[1].id);
  const guide=saved[0].shots[0].guideId;
  assert(guide);
  for(const film of saved){
    assert.equal(film.shots.length,5);
    assert(film.shots.every(shot=>shot.guideId===guide));
    assert(film.shots[0].action.includes('Follow the signal lights'));
    report.variants.push({aspect:film.aspect,shots:film.shots.length,sameGuide:true});
  }
  assert.deepEqual(blocked,[]);
  await write('planners',report);
  console.log('Shorts, faceless and variant planners passed',width);
});
