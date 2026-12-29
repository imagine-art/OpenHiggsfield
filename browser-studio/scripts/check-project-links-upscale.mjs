// Exercise both entry pages in new windows, then switch kind in the same tab.
// No model file or result is simulated and no generation is requested.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {checkBrowser,root} from './check-browser.mjs';
import {upscaleCheck} from '../packages/on-device/src/vendor/massless/image-tools.js';

const source = {
  image:{file:'docs/local-runs/image.png', label:'Picture', action:'Add a picture', hash:'#/upscale'},
  video:{file:'apps/web/public/reel/after-hours.mp4',label:'Clip',action:'Add a clip',hash:'#/upscale?kind=video'}
};
for(const [factor,limit] of [[2,2048],[4,1536]]){
  assert.deepEqual(upscaleCheck(limit,200,factor),{ok:true,out:{w:limit*factor,h:200*factor}});
  assert.equal(upscaleCheck(200,limit+1,factor).ok,false);
}
for(const first of ['image','video']) {
  await checkBrowser(async({page,width,mobile,base,goto,route,capture,write})=>{
    page.setDefaultNavigationTimeout(30000);
    const errors=[];
    await page.route('**/*',handler=>{
      const r=handler.request();
      if(r.url().startsWith(base) && ['GET','HEAD'].includes(r.method()) && !r.url().endsWith('.onnx'))return handler.continue();
      errors.push('Unexpected network request');
      return handler.abort();
    });
    const tab=label=>page.getByRole('tab',{name:label,exact:true});
    const choose=async locator=>mobile?locator.tap():locator.click();
    const verify=async kind=>{
      const {label,action}=source[kind];
      await tab(label).waitFor();
      assert.equal(await tab(label).getAttribute('aria-selected'),'true');
      await page.locator('.upscale-box button.slot-ask').filter({hasText:action}).waitFor();
      if(kind==='image'){
        assert.equal(await tab('In this browser').getAttribute('aria-selected'),'true');
        await choose(tab('4×'));
        assert.equal(await tab('4×').getAttribute('aria-selected'),'true');
      }else{
        assert.equal(await tab('In this browser').count(),0);
        await page.locator('.upscale-bar button[aria-label^="Model:"]').waitFor();
      }
    };
    const run=async(kind,fresh)=>{
      await goto('#/ai-'+kind+'-upscaler');
      const link=page.locator('.ideas-go');
      await link.waitFor();
      assert.equal(await link.getAttribute('href'),source[kind].hash);
      await choose(link);
      await route(source[kind].hash);
      await verify(kind);
      if(!fresh)return;
      await page.locator('.upscale-box button.slot-ask').click();
      const field=page.getByRole('dialog').locator('input[type=file]');
      assert((await field.getAttribute('accept')).startsWith(kind+'/'));
      await field.setInputFiles(join(root,source[kind].file));
      await page.getByRole('button',{name:'Change Your file',exact:true}).waitFor();
      const dimensions=await page.waitForFunction(kind=>{
        const media=document.querySelector(kind==='image'?'.upscale-box img':'.upscale-box video');
        if(!media)return;
        const size=kind==='image'?[media.naturalWidth,media.naturalHeight]:[media.videoWidth,media.videoHeight];
        if(size.every(n=>n>0))return size;
      },kind);
      const pixels=await dimensions.jsonValue();
      assert.deepEqual(pixels,kind==='image'?[768,768]:[640,360]);
      await capture('upscale-'+kind);
      return pixels;
    };
    const second=first==='video'?'image':'video';
    const pixels=await run(first,true);
    await run(second,false);
    await goto(source[first].hash);
    await verify(first);
    await page.reload();
    await verify(first);
    assert.deepEqual(errors,[]);
    await write('upscale-'+first,{width,fresh:first,subsequent:second,returned:first,pixels,reload:true,
      limits:{x2:2048,x4:1536},submitted:false,limitation:'Checks input, route and size policy only. No model enlargement.'});
    console.log('Upscale input passed',first,width);
  });
}
