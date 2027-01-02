// Offline verification by default. Only --generate permits two local Z-Image
// variations. Refuse any overlapping or out-of-order generation requests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const root=new URL('../docs/controls/image-real/',import.meta.url);
const source=new URL('../docs/local-runs/image.png',import.meta.url);
const sourceProof=new URL('../docs/local-runs/image.json',import.meta.url);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const model='Z-Image Turbo';
const prompt='A blue enamel kettle on an oak table beside a bright window, with a small yellow cup in the sunlight.';
const seeds=[138,139];
const request={provider:'comfyui',model,prompt,width:512,height:384};
const read=name=>readFile(new URL(name,root));
const save=(name,value)=>writeFile(new URL(name,root),value);
const checkPng=buffer=>{
  assert.equal(buffer.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([buffer.readUInt32BE(16),buffer.readUInt32BE(20)],[512,384]);
  return digest(buffer);
};
async function baseImage(){
  const evidence=JSON.parse(await readFile(sourceProof));
  assert.equal(evidence.model,model);
  assert.equal(evidence.licence,'Apache-2.0');
  const result=digest(await readFile(source));
  assert.equal(result,evidence.nativeSha256);
  assert.equal(result,evidence.sha256);
  return result;
}
async function verify(browser){
  const report=JSON.parse(await read('evidence.json'));
  assert.equal(report.source,await baseImage());
  assert.equal(report.licence,'Apache-2.0');
  assert.equal(report.screen,'Image');
  assert.deepEqual(report.seeds,seeds);
  assert.deepEqual(report.sequence,seeds.flatMap(seed=>['submit '+seed,'received '+seed]));
  assert.deepEqual(report.request,request);
  assert.equal(report.sent,seeds.length);
  assert.ok(report.seconds>0 && Number.isFinite(Date.parse(report.captured)));
  const {restored,screens,...captured}=report;
  assert.deepEqual(JSON.parse(await read('capture.json')),captured);
  assert.equal(restored.length,seeds.length);
  const hashes=new Set();
  const page=await browser.newPage({offline:true});
  try {
    for(const seed of seeds){
      const file=await read(seed+'.png');
      const sha=checkPng(file);
      assert.equal(sha,report.native[seed]);
      assert(restored.includes(sha));
      const range=await page.evaluate(async bytes=>{
        const bitmap=await createImageBitmap(await (await fetch('data:image/png;base64,'+bytes)).blob());
        const ctx=new OffscreenCanvas(96,72).getContext('2d');
        ctx.drawImage(bitmap,0,0,96,72);
        bitmap.close();
        return new Set(new Uint32Array(ctx.getImageData(0,0,96,72).data.buffer)).size;
      },file.toString('base64'));
      assert.ok(range>120);
      hashes.add(sha);
    }
    assert.equal(hashes.size,seeds.length);
    for(const id of ['settings','results','reused']){
      const photo=await read(id+'.jpg');
      assert.equal(photo.readUInt16BE(0),0xffd8);
      assert.equal(photo.readUInt16BE(photo.length-2),0xffd9);
      assert.equal(digest(photo),screens[id]);
    }
    console.log('Verified two original reference-guided images, restored after reload.',report.seconds+'s');
  } finally {await page.close()}
}

async function capture(browser){
  if(!process.env.COMFYUI_DIR)throw Error('Use an exclusive slot with the installed shared model and ComfyUI running.');
  const sourceSha=await baseImage();
  await mkdir(root,{recursive:true});
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../../runtime/launch.mjs');
  const {url,stop}=await launch({localPort:0});
  let page;
  try {
    assert.equal(new URL(url).hostname,'127.0.0.1');
    const issues=[],native={},screens={},submitted=new Set(),writes=[],sequence=[];
    page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
    page.setDefaultTimeout(20000);
    const button=name=>page.getByRole('button',{name,exact:true});
    const dialog=page.getByRole('dialog');
    const snap=async id=>{
      const buffer=await page.screenshot({path:fileURLToPath(new URL(id+'.jpg',root)),animations:'disabled'});
      screens[id]=digest(buffer);
    };
    page.on('pageerror',()=>issues.push('Page error'));
    page.context().on('requestfinished',request=>{
      if(new URL(request.url()).pathname==='/generate'&&request.method()==='POST')
        sequence.push('received '+request.postDataJSON().seed);
    });
    page.context().on('response',response=>{
      if(new URL(response.url()).pathname!=='/generate'||response.request().method()!=='POST')return;
      const {seed}=response.request().postDataJSON();
      writes.push(response.json().then(async data=>{
        if(!/^data:image\/png;base64,/.test(data.image))throw Error('Expected a local PNG.');
        const bytes=Buffer.from(data.image.split(',')[1],'base64');
        native[seed]=checkPng(bytes);
        await save(seed+'.png',bytes);
      }).catch(()=>{issues.push('Invalid image reply')}));
    });
    await page.context().route('**/*',async route=>{
      const req=route.request();
      const target=new URL(req.url());
      const local=target.protocol==='http:' && target.hostname==='127.0.0.1';
      if(local && ['GET','HEAD','OPTIONS'].includes(req.method())&&!target.pathname.startsWith('/__models/'))return route.continue();
      if(local && req.method()==='POST'&&target.pathname==='/local-video'){
        const body=req.postDataJSON();
        if(body.action==='inspect'&&body.model==='wan-t2v')return route.continue();
      }
      if(local && req.method()==='POST'&&target.pathname==='/generate'){
        try{
          const {image,seed,...body}=req.postDataJSON();
          assert.deepEqual(body,request);
          assert(submitted.size<seeds.length && !submitted.has(seed));
          assert.equal(seed,seeds[submitted.size]);
          if(seed===seeds[1])assert.equal(sequence.at(-1),'received '+seeds[0],'The app sent the second job before receiving the first.');
          assert(/^data:image\/png;base64,/.test(image));
          assert.equal(digest(Buffer.from(image.split(',')[1],'base64')),sourceSha);
          submitted.add(seed);
          sequence.push('submit '+seed);
          return route.continue();
        } catch { issues.push('Unexpected or overlapping render.') }
      }
      issues.push('Unexpected '+req.method()+' request.');
      return route.abort();
    });

    await page.goto(url + '#/gpu');
    await button('Run on your own GPU').click();
    await button('Make an image').click();
    await button('Open Image').click();
    await button('Model: '+model).click();
    await button('Connected').click();
    await dialog.getByRole('searchbox').fill(model);
    const models=dialog.locator('.model-row[aria-pressed=true]');
    await models.click();
    await button('Shape: 1:1').click();
    await page.getByRole('menuitemradio',{name:'4:3',exact:true}).click();
    await button('Size: Draft · 512×384').waitFor();
    const box=page.getByRole('textbox',{name:'Prompt',exact:true});
    await box.fill(prompt);
    await button('Add reference pictures').click();
    await dialog.locator('input[type=file]').setInputFiles(fileURLToPath(source));
    await dialog.waitFor({state:'hidden'});
    await button('More').click();
    await button('Variations').click();
    await page.getByLabel('First seed',{exact:true}).fill('136');
    await button('Next batch').click();
    assert.equal(await page.getByRole('status',{name:'Planned seeds'}).innerText(),'Seeds: 138, 139');
    await snap('settings');
    await button('Return to prompt').click();
    assert.deepEqual(issues,[]);
    const start=Date.now();
    await button('Generate').click();
    const results=page.locator('article.made .made-open');
    const failed=page.locator('article.made-failed');
    await results.nth(1).or(failed.first()).first().waitFor({timeout:25*60*1000});
    const seconds=(Date.now()-start)/1000;
    assert.equal(await failed.count(),0);
    assert.equal(submitted.size,2);
    assert.equal(await results.count(),2);
    await Promise.all(writes);
    assert.deepEqual(issues,[]);
    assert.equal(Object.keys(native).length,seeds.length);
    const captured={licence:'Apache-2.0',screen:'Image',seconds,captured:new Date().toISOString(),source:sourceSha,
      seeds,sent:submitted.size,sequence,request,native};
    await save('capture.json',JSON.stringify(captured,null,2)+'\n');
    await snap('results');
    await page.reload();
    await button('Model: '+model).waitFor();
    await button('View 2').or(results.nth(1)).first().waitFor();
    if(await button('View 2').isVisible())await button('View 2').click();
    await results.nth(1).waitFor();
    const restored=[];
    for(let i=0;i<2;i++){
      await results.nth(i).click();
      const detail=await dialog.innerText();
      const seed=Number(detail.match(/Seed (\d+)/)?.[1]);
      assert(seeds.includes(seed));
      const [item]=await Promise.all([
        page.waitForEvent('download'),dialog.getByRole('button',{name:'Download',exact:true}).click()
      ]);
      const bytes=await readFile(await item.path());
      assert.equal(digest(bytes),native[seed]);
      restored.push(digest(bytes));
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
    }
    await button('Variations').click();
    await button('Add as reference').first().click();
    await button('Attached').waitFor();
    await snap('reused');
    await dialog.locator('.variation-choice .menu-item').first().click();
    assert.equal(await box.inputValue(),prompt);
    await button('More settings').click();
    const seed=Number(await page.getByPlaceholder('Random',{exact:true}).inputValue());
    assert([139,140].includes(seed));
    assert.deepEqual(issues,[]);
    const evidence={...captured,restored,screens};
    await save('evidence.json',JSON.stringify(evidence,null,2)+'\n');
  } finally {await page?.close();await stop()}
}
if(process.argv.length>3 || (process.argv.length===3&&process.argv[2]!=='--generate')){
  throw Error('Run without arguments to verify existing files. Only --generate may start two local images.');
}
const browser=await chromium.launch({channel:process.env.SCREEN_BROWSER||'chrome',headless:true});
try{
  if(process.argv[2]==='--generate')await capture(browser);
  await verify(browser);
}finally{await browser.close()}
