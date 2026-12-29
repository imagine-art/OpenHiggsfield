// Check the local production build only. Replays measurements without a server by default.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {directory,sourceId,screenId} from './check-access-proof.mjs';

const team='/enterprise-help-center';
// Reference bounds are CSS pixels. No public markup, artwork or page data is needed.
const cases=[
  ['partners','/affiliate/terms-of-use-agreement','#/learn/help/support',[32,112,326,96],[424,112,880,112]],
  ['storage','/cookie-notice','#/profile',[35,112,321,56],[560,112,321,56]],
  ['privacy','/privacy-policy','#/sources',[98,112,195,36],[424,112,354,56]],
  ['terms','/terms-of-use-agreement','#/gpu',[32,112,326,72],[424,112,591,56]],
  ['team',team,'#/learn?lesson=move',[48,330,146,28],[606,194,292,42]],
  ['start',team+'/getting-started','#/learn?lesson=move',[72,112,246,32],[132,216,396,56]],
  ['accounts',team+'/manage-account','#/team-plan',[72,112,139,32],[132,216,222,56]],
  ['tools',team+'/platform','#/learn?lesson=film',[72,112,302,64],[132,216,525,56]],
  ['help',team+'/support','#/learn/changes',[72,112,129,32],[132,216,208,56]],
];
const source=await sourceId('learning');
if(process.argv[2]==='--browser'){
  process.env.STUDIO_SCREEN_DIR=directory;
  const {checkBrowser}=await import('./check-browser.mjs');
  await checkBrowser(async({page,base,goto,route,capture,write,width,mobile})=>{
    const screens={};
    const rejected=[];
    await page.route('**/*',r=>{
      if(!r.request().url().startsWith(base)||!['GET','HEAD'].includes(r.request().method())){
        rejected.push(r.request().method());
        return r.abort();
      }
      return r.fallback();
    });
    for(const [id,path,target] of cases){
      await goto('#'+path);
      const root=page.locator('.local-help[data-guide="'+id+'"]');
      await root.waitFor();
      await page.evaluate(()=>document.fonts.ready);
      await capture('guide-'+id);
      const record=await root.evaluate((el,compact)=>{
        const measure=selector=>{
          const node=el.querySelector(selector);
          if(!node)return null;
          const box=node.getBoundingClientRect();
          return [box.x,box.y,box.width,box.height].map(Math.round);
        };
        return {
          path:location.hash.slice(1),width:document.documentElement.scrollWidth,
          label:el.querySelector('h1').innerText,heading:measure(compact?'h2':'h1'),
          trail:measure('.guide-trail'),search:measure('input[type=search]'),
          first:measure(el.dataset.guide==='team'?'details':'details summary'),
          action:measure('details[open] a'),article:el.querySelector('details[open] p').innerText.length,
          loaded:el.querySelector('details[open] a').getAttribute('href'),
        };
      },id==='team'&&mobile);
      console.log(width,id,record.heading,record.first);
      const summary=root.locator('details summary').first();
      await summary.click();
      await root.locator('details[open] a').waitFor({state:'hidden'});
      await summary.click();
      const link=root.locator('details[open] a').first();
      await link.waitFor();
      assert.equal(await link.getAttribute('href'),target);
      await link.click();
      await route(target);
      await root.waitFor({state:'detached'});
      await page.locator('main > :not(.page-wait)').first().waitFor();
      assert.doesNotMatch(await page.locator('main').innerText(),/There is no page here|This page stopped working/);
      screens[id]={...record,reopened:true,destination:new URL(page.url()).hash,picture:await screenId('guide-'+id,width)};
    }
    assert.deepEqual(rejected,[]);
    await write('guides',{width,source,screens});
  });
}
const box=(actual,reference,id)=>{
  assert.equal(actual.length,4,id);
  for(const [i,n] of actual.entries()){
    assert.ok(Math.abs(n-reference[i])<=2,id+' measured '+actual+' expected '+reference);
  }
};
for(const width of [390,1440]){
  const facts=JSON.parse(await readFile(join(directory,'guides-'+width+'.json'),'utf8'));
  assert.equal(facts.source,source);
  assert.equal(facts.width,width);
  assert.deepEqual(Object.keys(facts.screens),cases.map(r=>r[0]));
  const phone=width===390;
  for(const [id,path,target,mobile,desktop] of cases){
    const screen=facts.screens[id];
    assert.equal(screen.picture,await screenId('guide-'+id,width));
    assert.equal(screen.path,path);
    assert.equal(screen.width,width);
    assert.ok(screen.reopened&&screen.label&&screen.article>80,id);
    assert.equal(screen.loaded,target);
    assert.equal(screen.destination,target);
    box(screen.heading,phone?mobile:desktop,id+' heading '+width);
    for(const bounds of [screen.search,screen.first,screen.action]){
      const [x,,w,h]=bounds;
      assert.ok(x>=0&&w>40&&x+w<=width+1&&h>=24,id+' clipped or undersized control '+bounds);
    }
    if(id==='team'){
      box(screen.first,phone?[48,378,288,336]:[96,560,322,384],id+' card '+width);
    }else if(path.startsWith(team+'/')){
      box(screen.trail,phone?[16,68,358,20]:[64,172,1312,20],id+' navigation '+width);
      box(screen.first,phone?[16,id==='tools'?217:193,358,80]:[72,313,1296,80],id+' first topic '+width);
    }
  }
}
console.log(cases.length,'guide layouts, disclosures and destinations verified at both widths.');
