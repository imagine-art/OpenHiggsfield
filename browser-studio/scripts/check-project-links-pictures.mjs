// Offline controls and saved-output verification, without attempting inference.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {checkBrowser,root} from './check-browser.mjs';

const cutout=JSON.parse(await readFile(join(root,'docs/local-runs/cutout.json')));
assert.equal(cutout.model,'U²-NetP');
assert.equal(cutout.reopened,true);
assert.equal(cutout.file,'apps/web/public/example-cutout.png');
assert.equal(createHash('sha256').update(await readFile(join(root,cutout.file))).digest('hex'),cutout.sha256);
const input=join(root,'docs/local-runs/image.png');
await checkBrowser(async({page,width,base,goto,button,capture,write})=>{
  const blocked=[];
  await page.route('**/*',reply=>{
    const request=reply.request();
    if(request.url().startsWith(base)&&['GET','HEAD'].includes(request.method())&&!request.url().endsWith('.onnx'))
      return reply.continue();
    blocked.push(request.method());
    return reply.abort();
  });
  async function attach(slot){
    await slot.click();
    const dialog=page.getByRole('dialog');
    await dialog.locator('input[type=file]').setInputFiles(input);
    await dialog.waitFor({state:'hidden'});
  }
  await goto('#/layers');
  await attach(page.locator('.layers-ask .slot-ask'));
  const subjects=['Quick','Anything','Person','Exact area'];
  for(const name of subjects){
    const choice=page.getByRole('tab',{name,exact:true});
    await choice.click();
    assert.equal(await choice.getAttribute('aria-selected'),'true');
    if(name==='Exact area')assert.equal(await button('Cut out the whole subject').count(),0);
    else assert(await button('Cut out the whole subject').isEnabled());
  }
  await capture('layers-choices');
  await goto('#/apps/relight');
  const app=page.locator('[data-tool="relight"]');
  await attach(app.locator('button.slot-ask').first());
  const lighting=['moonlight','above'];
  for(const label of lighting){
    const option=app.locator('fieldset.choices button').filter({hasText:label}).first();
    await option.click();
    assert.equal(await option.getAttribute('aria-pressed'),'true');
  }
  await capture('relight-choices');
  await goto('#/motion');
  const photo=page.locator('.motion-side .slot button').first();
  await attach(photo);
  await page.waitForFunction(()=>document.querySelector('.motion-side .slot img')?.naturalWidth===768);
  await page.waitForFunction(()=>!document.querySelector('.motion-screen .motion-wait'));
  assert(await button('Measure depth').isEnabled());
  await capture('depth-choices');
  assert.deepEqual(blocked,[]);
  await write('pictures',{width,subjects,lighting,depthControl:true,cutoutSha256:cutout.sha256,
    modelRuns:0,limitations:'Saved cutout verified. No depth, relight, matting or subject model ran in this check.'});
  console.log('Picture controls and original cutout digest passed at',width);
});
