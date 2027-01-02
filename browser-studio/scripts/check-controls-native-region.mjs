// Read only by default. The explicit --generate flag permits a single local,
// masked Z-Image Turbo request with the existing paired studio and installed weights.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const destination = new URL('../docs/controls/region-real/',import.meta.url);
const source = new URL('../docs/local-runs/image.png',import.meta.url);
const imageReport = new URL('../docs/local-runs/image.json',import.meta.url);
const name = 'Z-Image Turbo';
const instruction = 'A glossy red enamel kettle with a rounded red lid and handle, warm sunlight, product photograph.';
const settings = {provider:'comfyui',model:name,width:512,height:512,strength:.76,prompt:instruction};
const digest = data => createHash('sha256').update(data).digest('hex');
const files = ['selection.png','input.png','guide.png','native.png','revision.png','select.jpg','review.jpg','handoff.jpg'];
const file = path=>new URL(path,destination);
const read = path=>readFile(file(path));
const save = (path,data)=>writeFile(file(path),data);
const dataURL = data=>'data:image/png;base64,'+data.toString('base64');
function png(bytes,size) {
  assert(bytes.length>128 && bytes.length<=8*1024*1024);
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[size,size]);
  return bytes;
}
function decode(value) {
  if(typeof value!=='string'||!/^data:image\/png;base64,/.test(value))throw Error('Expected a PNG data URL.');
  return png(Buffer.from(value.split(',')[1],'base64'),512);
}
async function sourceBytes() {
  const report=JSON.parse(await readFile(imageReport));
  const image=png(await readFile(source),768);
  assert.equal(report.model,name);
  assert.equal(report.licence,'Apache-2.0');
  assert.equal(report.nativeSha256,digest(image));
  assert.equal(report.sha256,digest(image));
  return image;
}
async function inspect(page) {
  // Compare the actual submitted guide to the exact PNG that the user saved.
  // Compare the interior of the revision to the raw result scaled through
  // the same 512-to-768 mapping. Every fully excluded pixel must match exactly.
  const original=await sourceBytes();
  const bytes=Object.fromEntries(await Promise.all(files.map(async path=>[path,await read(path)])));
  const images={original:dataURL(original)};
  for(const path of files){
    const buffer=bytes[path];
    if(path.endsWith('.png')) images[path]=dataURL(png(buffer,['selection.png','revision.png'].includes(path)?768:512));
    else {
      assert.equal(buffer.readUInt16BE(0),0xffd8);
      assert.equal(buffer.readUInt16BE(buffer.length-2),0xffd9);
    }
  }
  const pixels=await page.evaluate(async input=>{
    const decoded=async (key,width,quality='low')=>{
      const bitmap=await createImageBitmap(await (await fetch(input[key])).blob());
      // Match the editor's browser canvas path. A software-only OffscreenCanvas
      // can choose a different resizing kernel and round interpolated RGB values.
      const layer=n=>Object.assign(document.createElement('canvas'),{width:n,height:n}).getContext('2d');
      const ctx=layer(width);
      ctx.imageSmoothingQuality=quality;
      if(quality==='high') {
        const full=layer(bitmap.width);
        full.drawImage(bitmap,0,0);
        ctx.fillStyle='#000';
        ctx.fillRect(0,0,width,width);
        ctx.drawImage(full.canvas,0,0,width,width);
      } else if(key==='native.png')ctx.drawImage(bitmap,0,0,512,512,0,0,width,width);
      else ctx.drawImage(bitmap,0,0);
      bitmap.close();
      return ctx.getImageData(0,0,width,width).data;
    };
    const before=await decoded('original',768), after=await decoded('revision.png',768);
    const selected=await decoded('selection.png',768), revision=await decoded('native.png',768);
    const target=await decoded('original',512,'high'), photo=await decoded('input.png',512);
    const expectedGuide=await decoded('selection.png',512,'high'), guide=await decoded('guide.png',512);
    let outside=0, protectedChanges=0, inside=0, changes=0, colorErrors=0, maskErrors=0;
    let unaligned=0, inputErrors=0, hole=0;
    const tones=new Set();
    for(let i=0;i<before.length;i+=4) {
      const x=i/4%768,y=Math.floor(i/3072);
      const value=selected[i];
      const changed=before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2]||before[i+3]!==after[i+3];
      if(value!==selected[i+1]||value!==selected[i+2]||selected[i+3]!==255)maskErrors++;
      if((x<132||x>636||y<132||y>636)&&value!==0)maskErrors++;
      if(x>=178&&x<=190&&y>=178&&y<=190){hole++;if(value||changed)maskErrors++}
      if(!value){outside++;if(changed)protectedChanges++}
      if(value===255) {
        inside++;
        if(changed)changes++;
        tones.add(revision[i]+revision[i+1]+revision[i+2]);
        for(let c=0;c<3;c++)if(Math.abs(after[i+c]-revision[i+c])>2)colorErrors++;
      }
    }
    for(let i=0;i<guide.length;i+=4){
      if(guide[i]!==guide[i+1]||guide[i]!==guide[i+2]||guide[i+3]!==255)maskErrors++;
      if(Math.abs(guide[i]-expectedGuide[i])>6)unaligned++;
      for(let c=0;c<3;c++)if(Math.abs(photo[i+c]-target[i+c])>2)inputErrors++;
    }
    return {outside,protectedChanges,inside,changes,colorErrors,maskErrors,unaligned,inputErrors,hole,tones:tones.size};
  },images);
  assert.equal(pixels.protectedChanges + pixels.maskErrors,0,JSON.stringify(pixels));
  assert.ok(pixels.outside>320000&&pixels.inside>220000&&pixels.changes>160000&&pixels.hole===169,JSON.stringify(pixels));
  assert.ok(pixels.colorErrors<500 && pixels.inputErrors<500 && pixels.unaligned<500 && pixels.tones>30,JSON.stringify(pixels));
  const hashes=Object.fromEntries(files.map(path=>[path,digest(bytes[path])]));
  return {source:digest(original),hashes,pixels};
}

async function verify(browser) {
  const proof=JSON.parse(await read('evidence.json'));
  assert.deepEqual(proof.request,settings);
  assert.equal(proof.sent,1);
  assert.equal(proof.licence,'Apache-2.0');
  assert.equal(proof.screen,'Image editor');
  assert.ok(proof.seconds>0 && Number.isFinite(Date.parse(proof.captured)));
  assert.equal(proof.restored,proof.hashes['revision.png']);
  assert.equal(proof.maskAfterUndo,proof.hashes['selection.png']);
  const {hashes,pixels,source,restored,...capture}=proof;
  assert.deepEqual(JSON.parse(await read('capture.json')),{...capture,nativeSha256:hashes['native.png'],revisionSha256:restored});
  const page=await browser.newPage({offline:true});
  try {
    const checked=await inspect(page);
    assert.deepEqual(proof.pixels,checked.pixels);
    assert.deepEqual(proof.hashes,checked.hashes);
    assert.equal(proof.source,checked.source);
    console.log('Local region edit verified.',proof.seconds+'s',checked.pixels);
  } finally {await page.close()}
}

async function capture(browser) {
  if(!process.env.COMFYUI_DIR)throw Error('Run with the shared local ComfyUI folder and an exclusive render slot.');
  await sourceBytes();
  await mkdir(destination,{recursive:true});
  process.env.STUDIO_NO_OPEN='1';
  const {launch}=await import('../../runtime/launch.mjs');
  const {url,stop}=await launch({localPort:0});
  let page;
  try {
    assert.equal(new URL(url).hostname,'127.0.0.1');
    page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
    page.setDefaultTimeout(18000);
    const button=name=>page.getByRole('button',{name,exact:true});
    const blocked=[];
    let sent=0;
    let sentFiles;
    let returned;
    page.on('pageerror',()=>blocked.push('Page error'));
    page.context().on('response',response=>{
      if(new URL(response.url()).pathname==='/generate' && response.request().method()==='POST'){
        returned=response.json().then(data=>decode(data.image)).catch(()=>undefined);
      }
    });
    await page.context().route('**/*',async route=>{
      const request=route.request();
      const target=new URL(request.url());
      const local=target.protocol==='http:'&&target.hostname==='127.0.0.1';
      if(local && ['GET','HEAD','OPTIONS'].includes(request.method()) && !target.pathname.startsWith('/__models/'))return route.continue();
      if(local && request.method()==='POST' && target.pathname==='/local-video'){
        const {action,model}=request.postDataJSON();
        if(action==='inspect'&&model==='wan-t2v')return route.continue();
      }
      if(local && request.method()==='POST' && target.pathname==='/generate' && sent===0){
        try {
          const {image,mask,...body}=request.postDataJSON();
          assert.deepEqual(body,settings);
          sentFiles={input:decode(image),guide:decode(mask)};
          sent++;
          return route.continue();
        } catch { blocked.push('Unexpected local edit settings.'); return route.abort(); }
      }
      blocked.push('Unexpected '+request.method()+' request.');
      return route.abort();
    });
    const download=async label=>{
      const [item]=await Promise.all([page.waitForEvent('download'),button(label).click()]);
      return png(await readFile(await item.path()),768);
    };
    const snap=async name=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.screenshot({path:fileURLToPath(file(name+'.jpg')),animations:'disabled'});
    };
    await page.goto(url + '#/gpu');
    await button('Advanced').click();
    await button('Other GPU tasks').click();
    await button('Edit a picture').click();
    await button('Open Image editor').waitFor();
    await page.getByRole('heading',{name,exact:true}).waitFor();
    await button('Open Image editor').click();
    await button('Edit it now').click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(fileURLToPath(source));
    const canvas=page.locator('canvas.paint-surface');
    const point=async (x,y)=>{
      const box=await canvas.boundingBox();
      return [box.x+box.width*x,box.y+box.height*y];
    };
    await button('Box').click();
    await canvas.scrollIntoViewIfNeeded();
    await page.mouse.move(...await point(.18,.18));
    await page.mouse.down();
    await page.mouse.move(...await point(.82,.82),{steps:8});
    await page.mouse.up();
    await button('Subtract').click();
    await canvas.scrollIntoViewIfNeeded();
    await page.mouse.click(...await point(.24,.24));
    const selection=await download('Download mask');
    await button('Clear').click();
    assert(await button('Preview edit').isDisabled());
    await button('Undo selection').click();
    const maskAfterUndo=digest(await download('Download mask'));
    assert.equal(maskAfterUndo,digest(selection));
    await page.getByRole('tab',{name:'AI edit',exact:true}).click();
    const strength=page.getByLabel('Edit strength');
    await strength.press('ArrowRight');
    assert.equal(await strength.inputValue(),'76');
    await page.getByLabel('Edit instruction').fill(instruction);
    await snap('select');
    assert.deepEqual(blocked,[]);
    assert.equal(sent,0);
    const start=Date.now();
    await button('Preview edit').click();
    const ready=button('Save revision to Library');
    const problem=page.locator('.retouch [role=alert]');
    await ready.or(problem).first().waitFor({timeout:20*60*1000});
    if(await problem.count())throw Error('The local model could not finish its region preview.');
    const seconds=(Date.now()-start)/1000;
    assert.equal(sent,1);
    const native=await returned;
    assert(native,'Expected a native PNG from the local model.');
    const edited=await download('Download PNG');
    const capture={screen:'Image editor',request:settings,sent,licence:'Apache-2.0',
      captured:new Date().toISOString(),seconds,maskAfterUndo};
    await Promise.all([
      save('selection.png',selection),save('guide.png',sentFiles.guide),save('input.png',sentFiles.input),
      save('native.png',native),save('revision.png',edited),
      save('capture.json',JSON.stringify({...capture,nativeSha256:digest(native),revisionSha256:digest(edited)},null,2)+'\n')
    ]);
    await page.getByLabel('Compare before and after').press('ArrowLeft');
    await snap('review');
    await ready.click();
    await page.getByRole('link',{name:'Turn into video',exact:true}).click();
    const image=page.locator('.slot-media img').first();
    await image.waitFor();
    await page.reload();
    await image.waitFor();
    const restored=await image.evaluate(async el=>{
      await el.decode();
      const buffer=await (await fetch(el.src)).arrayBuffer();
      const hash=await crypto.subtle.digest('SHA-256',buffer);
      return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
    });
    assert.equal(restored,digest(edited));
    await snap('handoff');
    assert.deepEqual(blocked,[]);
    const report={...capture,restored,...await inspect(page)};
    await save('evidence.json',JSON.stringify(report,null,2)+'\n');
  } finally {
    await page?.close();
    await stop();
  }
}

if(process.argv.length>3 || (process.argv.length===3&&process.argv[2]!=='--generate')){
  throw Error('Run without arguments to verify existing files. Only --generate may start a local edit.');
}
const browser=await chromium.launch({channel:process.env.SCREEN_BROWSER||'chrome',headless:true});
try {
  if(process.argv[2]==='--generate')await capture(browser);
  await verify(browser);
} finally {await browser.close()}
