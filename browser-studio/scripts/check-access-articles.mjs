import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {directory,sourceId,screenId} from './check-access-proof.mjs';
const routes=JSON.parse(await readFile(join(directory,'routes.json'),'utf8'));
const paths=Object.values(routes).flat();
const source=await sourceId('learning');
if(process.argv[2]==='--browser'){
  process.env.STUDIO_SCREEN_DIR=directory;
  const {checkBrowser}=await import('./check-browser.mjs');
  await checkBrowser(async({page,goto,write,capture,width})=>{
    await goto('#/creator-hub/help-center');
    await page.locator('.local-help').waitFor();
    const records=await page.evaluate(async paths=>{
      const result=[];
      for(const path of paths){
        const old=document.querySelector('.local-help');
        location.hash='#'+path;
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        for(let i=0;old?.isConnected&&i<6;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
        const card=document.querySelector('.local-help details[open]');
        if(!card)throw Error('No article '+path);
        const r=card.getBoundingClientRect();
        const heading=document.querySelector('.local-help h1').getBoundingClientRect();
        result.push({path:location.hash.slice(1),title:[heading.x,heading.y,heading.width,heading.height].map(Math.round),article:card.querySelector('summary').innerText,
          length:card.querySelector('p').innerText.length,href:card.querySelector('a').getAttribute('href'),
          width:document.documentElement.scrollWidth,box:[r.x,r.y,r.width,r.height].map(Math.round)});
      }
      return result;
    },paths);
    await capture('articles');
    await write('articles',{source,records,picture:await screenId('articles',width)});
    console.log(width,records.length,'articles');
  });
}
for(const w of [390,1440]){
  const data=JSON.parse(await readFile(join(directory,'articles-'+w+'.json'),'utf8'));
  assert.equal(data.source,source);
  assert.equal(data.picture,await screenId('articles',w));
  assert.deepEqual(data.records.map(r=>r.path),paths);
  assert.ok(paths.length>=120&&new Set(data.records.map(r=>r.article)).size>=20);
  for(const r of data.records){
    assert.ok(r.title[0]>=0&&r.title[0]+r.title[2]<=w+1&&r.title[3]>=30);
    assert.ok(r.width===w&&r.article&&r.length>=80&&r.box[0]>=0&&r.box[0]+r.box[2]<=w+1&&r.box[3]>=70,r.path);
    assert.match(r.href,/^#\/(?:learn|editor|cinema|storyboard|mcp|profile|contests|pricing|creator-hub|assets|gpu|team-plan|audio|ai|supercomputer|layers|katana|studios|canvas|sources|apps|upscale)(?:$|[/?])/);
  }
}
console.log(paths.length,'local article links verified at both sizes.');
