// Replay the saved, real foreground result without loading any model.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import decoder from '@pdf-lib/upng';
import {checkBrowser,root} from './check-browser.mjs';
import {downloadButton} from './editor-output.mjs';

const report=JSON.parse(await readFile(join(root,'docs/local-runs/cutout.json'),'utf8'));
assert.equal(report.file,'apps/web/public/example-cutout.png');
const bytes=await readFile(join(root,report.file));
assert.equal(createHash('sha256').update(bytes).digest('hex'),report.sha256);
assert.equal(report.weights,'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8');
assert.equal(report.backend,'wasm');
assert.equal(report.reads,1);
assert.equal(report.networkRequests,0);
assert.equal(report.reopened,true);
assert(report.seconds>0);
const png=decoder.default ?? decoder;
const image=png.decode(Uint8Array.from(bytes).buffer);
assert.deepEqual([image.width,image.height],[600,640]);
const raw=new Uint8Array(png.toRGBA8(image)[0]);
let clear=0,opaque=0;
for(let i=3;i<raw.length;i+=4) {
  if(raw[i]<8) clear++;
  else if(raw[i]>245) opaque++;
}
const alpha=(x,y)=>raw[(y*600+x)*4+3];
assert(clear>275000 && opaque>50000 && opaque<95000);
for(const point of [[300,100],[300,178],[300,340],[320,455]])assert(alpha(...point)>220);
for(const point of [[20,40],[590,600],[480,300],[130,360],[100,530]])assert(alpha(...point)<16);
await checkBrowser(async({page,goto,capture,write,width,link,button,mobile})=>{
  await goto('#/apps/image-background-remover');
  const remove=button('Remove the background');
  await remove.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const rect=async selector=>{
    const {x,y,width,height}=await page.locator(selector).boundingBox();
    return [x,y,width,height].map(Math.round);
  };
  const layout={
    hero:await rect('.subject-hero'),heading:await rect('.subject-hero h1'),comparison:await rect('.subject-hero .compare'),
    action:await rect('.subject-hero .slot-ask'),guide:await rect('.subject-guide h2'),
  };
  console.log(width,layout,{clear,opaque});
  await capture('subject');
  assert.deepEqual(layout,mobile ? {
    hero:[16,96,358,451],heading:[32,112,326,60],comparison:[32,268,326,183],
    action:[32,467,326,48],guide:[16,587,358,108],
  } : {
    hero:[80,108,1280,649],heading:[105,133,547,96],comparison:[720,117,631,631],
    action:[105,301,547,48],guide:[16,817,1408,112],
  });
  const range=page.getByRole('slider',{name:'Compare before and after'});
  await range.press('Home');
  assert.equal(await range.inputValue(),'0');
  await range.press('End');
  assert.equal(await range.inputValue(),'100');
  assert.equal(await link('Apps').filter({visible:true}).first().getAttribute('href'),'#/apps');
  const colors=page.getByRole('group',{name:'Preview background'});
  const field=page.locator('.subject-scene>div').first();
  const before=await field.evaluate(e=>getComputedStyle(e).backgroundImage);
  await colors.getByRole('button',{name:'Gallery'}).click();
  assert.notEqual(await field.evaluate(e=>getComputedStyle(e).backgroundImage),before);
  assert.equal(await button('Gallery').getAttribute('aria-pressed'),'true');
  await page.locator('.subject-scene').evaluate(e=>e.scrollIntoView({block:'start'}));
  await capture('surfaces');
  const related=page.locator('.subject-next a');
  assert.deepEqual(await related.evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
    ['product-shot','billboard','poster','product-spin'].map(id=>'#/apps/'+id));
  await related.first().scrollIntoViewIfNeeded();
  await page.locator('.subject-next img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode()})));
  await capture('related');
  const faq=page.locator('.subject-faq details').last();
  await faq.locator('summary').click();
  await faq.locator('p').waitFor();
  assert.equal(await page.locator('.subject-links a').count(),4);
  await capture('advice');
  const sample=await downloadButton(page,link('Download the example cutout'));
  assert(sample.equals(bytes));
  await remove.click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,report.input));
  const quick=page.getByRole('tab',{name:'Quick',exact:true});
  await quick.waitFor();
  assert.equal(await quick.getAttribute('aria-selected'),'true');
  assert(await button('Cut out the whole subject').isEnabled());
  await page.getByText(/U²-NetP finds the main subject/).waitFor();
  if(mobile)await quick.evaluate(el=>el.scrollIntoView({block:'center'}));
  await capture('options');
  await write('subject',{...layout,clear,opaque,sha256:report.sha256,exactExample:true,checksModel:false,previewBackgrounds:3,related:4,faq:true});
});
