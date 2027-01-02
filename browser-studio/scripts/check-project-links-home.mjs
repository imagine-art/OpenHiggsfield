// Replay Home with a real local Library file. The page exercises no paid source or model.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {checkBrowser, root} from './check-browser.mjs';

const sample=JSON.parse(await readFile(join(root,'docs/local-runs/cutout.json')));
const image=join(root,sample.file);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const original=digest(await readFile(image));
assert.equal(original,sample.sha256);

await checkBrowser(async ({page,base,mobile,width,goto,capture,route,write,button})=>{
  page.setDefaultNavigationTimeout(30000);
  const blocked=[];
  await page.route('**/*',req=>{
    if(req.request().url().startsWith(base)&&['GET','HEAD'].includes(req.request().method()))return req.continue();
    blocked.push(req.request().method());
    return req.abort();
  });
  const home=async()=>{
    await goto('#/home');
    await page.locator('.home .wall-tile').nth(5).waitFor();
  };
  const click=async locator=>mobile?locator.tap():locator.click();
  await home();
  await page.evaluate(()=>document.fonts.ready);
  const geometry=JSON.parse(await readFile(join(root,'docs/navigation/geometry-'+width+'.json')));
  const boxes={};
  for(const key of ['.top','.spotlight','.tool-cover','.launch-wrap','.launch-card','.gpu-banner','.wall-promo','.wall-tile']){
    const box=await page.locator(key).first().boundingBox();
    boxes[key]=[box.x,box.y,box.width,box.height].map(Math.round);
    assert.deepEqual(boxes[key],geometry[key],key+' differs from the recorded comparison');
  }
  await capture('home');
  assert.equal(await page.locator('.launch-card').count(),8);
  const rail=await page.locator('.launch-card').evaluateAll(cards=>cards.map(c=>c.getAttribute('href')));
  assert.equal(new Set(rail).size,8);
  const destinations=[];
  for(let i=0;i<6;i++){
    const tile=page.locator('.home .wall-tile').nth(i);
    const name=await tile.locator('strong').innerText();
    const href=await tile.getAttribute('href');
    assert.ok(href.startsWith('#/'));
    await click(tile);
    await route(href);
    await button('Model: '+name).waitFor();
    destinations.push({name,href});
    await home();
  }
  const tabs=page.locator('.portal').getByRole('tab');
  assert.equal(await tabs.count(),5);
  for(const [i,href] of [[1,'#/motion'],[2,'#/studios/anime'],[3,'#/studios/ads'],[4,'#/studios/musical'],[0,'#/cinema']]){
    await click(tabs.nth(i));
    assert.equal(await tabs.nth(i).getAttribute('aria-selected'),'true');
    assert.equal(await page.locator('.portal-text a').getAttribute('href'),href);
  }
  await goto('#/library');
  await page.getByLabel('Library files').setInputFiles(image);
  await button('Select example-cutout.png').waitFor();
  await home();
  const latest=page.locator('.home article.made .made-open');
  await latest.waitFor();
  await latest.scrollIntoViewIfNeeded();
  await capture('home-recent');
  await click(latest);
  const modal=page.getByRole('dialog');
  await modal.locator('.viewer-media img').waitFor();
  await modal.getByRole('button',{name:'Add to favourites'}).click();
  await modal.getByRole('button',{name:'Remove from favourites'}).waitFor();
  await page.reload();
  await click(latest);
  await modal.getByRole('button',{name:'Remove from favourites'}).waitFor();
  const [download]=await Promise.all([
    page.waitForEvent('download'),modal.getByRole('button',{name:'Download',exact:true}).click()
  ]);
  assert.equal(digest(await readFile(await download.path())),original);
  await capture('home-reopened');
  await modal.getByText('Edit a region',{exact:true}).click();
  await page.locator('.paint-surface').waitFor();
  await page.getByRole('tab',{name:'AI edit',exact:true}).click();
  const field=page.getByRole('textbox',{name:'Edit instruction'});
  const prompt='Add a blue stripe near the base of the kettle';
  await field.fill(prompt);
  assert.equal(await field.inputValue(),prompt);
  assert.deepEqual(blocked,[]);
  await write('home',{width,boxes,rail,destinations,studioTabs:5,recentFileSha256:original,
    favouriteRestored:true,regionOpen:true,generated:false});
  console.log('Home handoffs, local picture and reload passed at',width);
});
