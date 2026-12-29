// Explicit post-coding check. The only allowed external requests fetch the
// signed-off model files from the worker manifest. No service credentials.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser,root } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';
import { MODELS,RUNTIME } from '../packages/on-device/src/vendor/massless/image-models.js';

if (process.argv[2]!=='--weights') throw Error('Use --weights when model testing is allowed.');
await checkBrowser(async ({page,goto,button,capture})=>{
  const models = ['depth','birefnet','modnet'];
  const files = id=>Object.values(MODELS[id].files).map(f=>f.url);
  const allowed = new Set([RUNTIME.lib.url,RUNTIME.wasm.url,...models.flatMap(files)]);
  const reads = new Set();
  await page.route(url=>allowed.has(url.href),route=>{
    assert.equal(route.request().method(),'GET');
    reads.add(route.request().url());
    return route.continue();
  });
  const choose = name=>page.getByRole('tab',{name,exact:true}).click();
  await goto('#/image-editing');
  await button('Edit it now').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/relight.jpg'));
  async function preview(task) {
    await button('Preview edit').click();
    const download = button('Download PNG');
    await download.waitFor({timeout:300000});
    const output = page.getByAltText('Edited preview');
    await output.evaluate(el=>el.decode());
    const metrics = await page.locator('.retouch .compare').evaluate(async compare=>{
      const [original,result]=compare.querySelectorAll('img');
      await Promise.all([original.decode(),result.decode()]);
      const w=original.naturalWidth,h=original.naturalHeight;
      if (w!==result.naturalWidth || h!==result.naturalHeight) throw Error('Wrong dimensions');
      const pixels=el=>{
        const ctx=new OffscreenCanvas(w,h).getContext('2d');
        ctx.drawImage(el,0,0);
        return ctx.getImageData(0,0,w,h).data;
      };
      const a=pixels(original), b=pixels(result);
      let changed=0, gray=0, opaque=0, clear=0, border=0;
      for(let i=0;i<a.length;i+=4) {
        if (b[i]===b[i+1] && b[i]===b[i+2]) gray++;
        if (b[i+3]>=180) opaque++;
        if (b[i+3]<=80) clear++;
        if (a[i]!==b[i] || a[i+1]!==b[i+1] || a[i+2]!==b[i+2] || a[i+3]!==b[i+3]) {
          changed++;
          if (i<4*w || i>=4*w*(h-1)) border++;
        }
      }
      return {changed,gray,opaque,clear,border,count:w*h};
    });
    assert.ok(metrics.changed>0,task+' made no change');
    if (task==='depth') assert.equal(metrics.gray,metrics.count);
    if (task==='portrait'||task==='detail') assert.ok(metrics.clear>0 && metrics.opaque>0,JSON.stringify(metrics));
    if (task==='erase'||task==='repair') assert.equal(metrics.border,0);
    const file = await downloadButton(page,download);
    assert.equal(file.toString('ascii',1,4),'PNG');
    await capture('photo-'+task);
    return file;
  }
  await choose('Cut out');
  for (const method of ['Portrait','Detail']) {
    await choose(method);
    await preview(method.toLowerCase());
    await button('Back to selection').click();
  }
  await choose('Depth');
  await preview('depth');
  await button('Back to selection').click();
  await choose('Relight');
  const left=await preview('relight-left');
  await button('Back to selection').click();
  await page.getByRole('slider',{name:'Across',exact:true}).press('End');
  const right=await preview('relight-right');
  assert.ok(!left.equals(right));
  await button('Save draft').click();
  await page.getByText('Draft saved in this browser.').waitFor();
  await page.reload();
  await button('Reopen draft').click();
  assert.ok(right.equals(await downloadButton(page,button('Download PNG'))));
  await button('Save revision to Library').click();
  await page.getByRole('heading',{name:'Saved to Library'}).waitFor();
  await button('Back to selection').click();
  await choose('Remove');
  await button('Brush').click();
  await page.locator('canvas.paint-surface').click();
  for (const method of ['Erase','Repair']) {
    await choose(method);
    await preview(method.toLowerCase());
    await button('Back to selection').click();
  }
  for(const id of models) assert.ok(files(id).some(file=>reads.has(file)),id+' was not requested');
},[1440]);
