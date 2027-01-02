// Simulated launcher metadata and an existing local JPEG only. Reject every
// unrecognized request, including any direct request to a paid service.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser,root } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';

const image=await readFile(join(root,'apps/web/public/reel/product-shot.avif'));
await checkBrowser(async({page,base,goto,button,capture,write,width})=>{
  const origin='http://127.0.0.1:47691',token='offline-review';
  const services=[['fal','fal','FLUX.1 Schnell'],['replicate','Replicate','FLUX.1 Schnell'],['imagineart','ImagineArt','ImagineArt 1.5']];
  const providers=services.map(([id])=>id);
  let preferredProvider;
  const calls=[],errors=[];
  await page.addInitScript(({origin,token})=>{
    window.__OPEN_STUDIO__={token,origin,comfy:location.origin+'/__comfy'};
  },{origin,token});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.fallback();
    const respond=json=>route.fulfill({json,headers:{'Access-Control-Allow-Origin':new URL(base).origin}});
    if(req.headers().authorization==='Bearer '+token){
      if(req.method()==='GET'&&url.pathname==='/status')return respond({
        comfy:false,installing:false,progress:0,models:[],providers,preferredProvider,
        recommendation:null,reason:'',diskGB:40,memoryGB:8,vramGB:0,gpu:'Fixture',
      });
      if(req.method()==='POST'&&url.pathname==='/generate'){
        calls.push(req.postDataJSON());
        return respond({image:'data:image/jpeg;base64,'+image.toString('base64')});
      }
    }
    errors.push(req.method()+' '+url.pathname);
    return route.abort();
  });
  const open=async()=>{
    await goto('#/gpu');
    await button('Use API').click();
    await button('Private launcher').click();
    assert.equal(await page.getByLabel('Pairing token').count(),0);
    assert.equal(await page.locator('input[type=password]').count(),0);
  };
  await open();
  const download=page.getByRole('link',{name:'Get the launcher',exact:true});
  await download.waitFor();
  assert.equal(await download.getAttribute('href'),'https://github.com/imagine-art/OpenHiggsfield/releases/latest');
  await page.getByText(/Use the arrow keys/).waitFor();
  await capture('instructions');
  await button('Back').click();
  await button('Private launcher').waitFor();
  await button('Back').click();
  assert.equal(calls.length,0);
  for(const [id,name,model] of services){
    preferredProvider=id;
    await open();
    const launch=button('Open Image with '+name);
    await launch.waitFor();
    const before=calls.length;
    if(id==='replicate')await capture('chosen');
    await launch.click();
    await button('Model: '+model+' · '+name).waitFor();
    assert.equal(await button('Add reference pictures').count(),0);
    assert.equal(await button('Draw on a picture').count(),0);
    assert.equal(await page.getByRole('group',{name:'How many'}).count(),0);
    const field=page.getByRole('textbox',{name:'Prompt',exact:true});
    const prompt='Offline request for '+name;
    await field.fill(prompt);
    assert.equal(calls.length,before);
    if (id==='fal') await capture('review');
    const review=async accept=>{
      const pending=page.waitForEvent('dialog');
      const click=button('Generate').click();
      const dialog=await pending;
      const text=dialog.message();
      if(accept)await dialog.accept();else await dialog.dismiss();
      await click;
      assert(text.includes(name)&&text.includes(model)&&text.includes(prompt)&&text.includes('may charge'));
    };
    if(id==='fal'){
      await review(false);
      await page.getByText('Cancelled. No prompt sent.',{exact:true}).first().waitFor();
      assert.equal(calls.length,0);
    }
    await review(true);
    await page.locator('article.made .made-open').first().click();
    const copy=await downloadButton(page,page.getByRole('dialog').getByRole('button',{name:'Download',exact:true}));
    assert(image.equals(copy));
    assert.deepEqual(calls.slice(before),[{provider:id,prompt}]);
    assert(await page.evaluate(value=>!JSON.stringify([localStorage,sessionStorage,location.href]).includes(value),token));
  }
  preferredProvider='unknown';
  await open();
  await download.waitFor();
  assert.equal(await page.getByRole('button',{name:/Open Image with/}).count(),0);
  assert.deepEqual(errors,[]);
  await write('simulated-launcher',{providers,blockedUnknown:true,declinedWithoutSubmission:true,
    setupCalls:0,requests:calls,fixture:'apps/web/public/reel/product-shot.avif',externalRequests:0});
  console.log(width,'all launcher choices, decline, single explicit simulation, exact downloads and unknown provider fallback passed');
});
