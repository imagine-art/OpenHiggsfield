// This offline save test always returns an existing studio preview. It never
// downloads or runs a model and writes no files to docs/local-runs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {checkBrowser,root} from './check-browser.mjs';
import {imageSeed,selectFullImage} from './image-proof-options.mjs';
const original=await readFile(join(root,'apps/web/public/reel/product-shot.avif'));
const prompt='Offline fixture for testing a full resolution request and a second unchanged download.';
await checkBrowser(async({page,base,goto,button,width,write})=>{
  const origin='http://127.0.0.1:47859',token='offline-save-only';
  const choice={id:'z-image',name:'Z-Image Turbo',license:'Apache-2.0',gb:12.2,installed:true,url:'https://huggingface.co/Comfy-Org/Z-Image-Turbo'};
  const errors=[],requests=[];
  const send=(route,json)=>route.fulfill({json,headers:{'access-control-allow-origin':new URL(base).origin}});
  await page.addInitScript(({origin,token})=>{
    window.__OPEN_STUDIO__={token,origin,comfy:location.origin+'/__comfy'};
  },{origin,token});
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===new URL(base).origin&&url.pathname.startsWith('/__comfy/')&&req.method()==='GET')
      return send(route,{devices:[{name:'MPS',vram_total:24*2**30}]});
    if(url.origin!==origin)return route.fallback();
    if(req.headers().authorization==='Bearer '+token){
      if(req.method()==='GET'&&url.pathname==='/status')return send(route,{
        memoryGB:24,vramGB:24,gpu:'Offline test',diskGB:100,comfy:true,installing:false,
        progress:100,models:[choice.name],recommendation:choice,reason:''});
      if(req.method()==='POST'&&url.pathname==='/generate'){
        requests.push(req.postDataJSON());
        return send(route,{image:'data:image/jpeg;base64,'+original.toString('base64')});
      }
    }
    errors.push(req.method()+' '+url.pathname);
    return route.abort();
  });
  await goto('#/gpu');
  await button('Run on your own GPU').click();
  await button('Make an image').click();
  await button('Open Image').click();
  await selectFullImage(page);
  const field=page.getByRole('textbox',{name:'Prompt',exact:true});
  await field.fill(prompt);
  await button('Generate').click();
  await page.locator('article.made .made-open').click();
  const download=async()=>{
    const pending=page.waitForEvent('download');
    await page.getByRole('dialog').getByRole('button',{name:'Download',exact:true}).click();
    const bytes=await readFile(await (await pending).path());
    assert.ok(original.equals(bytes));
  };
  await download();
  await page.reload();
  await goto('#/assets');
  await page.locator('.library-item').getByRole('button',{name:'Open '+prompt.slice(0,60),exact:true}).click();
  await download();
  await page.getByRole('link',{name:'Reuse settings',exact:true}).click();
  await button('Model: Z-Image Turbo').waitFor();
  await button('Shape: 1:1').waitFor();
  await button('Size: Full · 768×768').waitFor();
  assert.equal(await field.inputValue(),prompt);
  await button('More settings').click();
  assert.equal(await page.getByPlaceholder('Random').inputValue(),String(imageSeed));
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[{provider:'comfyui',model:choice.name,prompt,seed:imageSeed,width:768,height:768,quality:'full'}]);
  await write('simulated-save',{fixture:'apps/web/public/reel/product-shot.avif',originalBytes:original.length,
    identicalDownloads:2,simulatedRequest:requests[0],restored:['prompt','shape','quality','model','seed']});
  console.log(width,'full image controls and two unchanged downloads in offline simulation');
});
