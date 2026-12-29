// Verify the actual PNG pixels through the production browser. No model or account.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { checkBrowser } from './check-browser.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const prompt = 'Light the far side of the glass.';
await checkBrowser(async ({page,width,base,button,link,goto,capture,write})=>{
  const blocked=[];
  await page.route('**/*',route=>{
    const request=route.request();
    if (request.url().startsWith(base) && ['GET','HEAD'].includes(request.method())) return route.continue();
    blocked.push(new URL(request.url()).pathname);
    return route.abort();
  });
  await goto('#/ai-image-editor');
  await page.getByRole('textbox',{name:'Prompt',exact:true}).fill(prompt);
  await button('Review').click();
  await page.waitForFunction(text=>location.hash.startsWith('#/image-editing?') &&
    new URLSearchParams(location.hash.split('?')[1]).get('prompt')===text,prompt);
  const original = await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=320; canvas.height=200;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='rgba(40,64,84,0.5)';
    ctx.fillRect(0,0,320,200);
    ctx.fillStyle='rgba(100,120,140,0.25)';
    ctx.fillRect(86,50,110,96);
    return canvas.toDataURL('image/png');
  });
  const downloaded=async (label,filename)=>{
    const [download]=await Promise.all([page.waitForEvent('download'),button(label).click()]);
    assert.equal(download.suggestedFilename(),filename);
    const bytes=await readFile(await download.path());
    assert.equal(bytes.readUInt32BE(16),320);
    assert.equal(bytes.readUInt32BE(20),200);
    return bytes;
  };
  await button('Edit it now').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({
    name:'translucent.png',mimeType:'image/png',buffer:Buffer.from(original.split(',')[1],'base64')
  });
  const instruction=page.getByRole('textbox',{name:'Edit instruction'});
  assert.equal(await instruction.inputValue(),prompt);
  await button('Box').click();
  const canvas=page.locator('canvas.paint-surface');
  await canvas.scrollIntoViewIfNeeded();
  const position=async (x,y)=>{
    const box=await canvas.boundingBox();
    return [box.x+x*box.width,box.y+y*box.height];
  };
  await page.mouse.move(...await position(.2,.2));
  await page.mouse.down();
  await page.mouse.move(...await position(.8,.8),{steps:8});
  await page.mouse.up();
  await button('Subtract').click();
  await canvas.scrollIntoViewIfNeeded();
  await page.mouse.click(...await position(.5,.5));
  await button('Show mask').click();
  await canvas.scrollIntoViewIfNeeded();
  await capture('mask-review');
  const mask=await downloaded('Download mask','selection.png');
  await button('Select all').click();
  const full=await downloaded('Download mask','selection.png');
  assert.notEqual(digest(full),digest(mask));
  await button('Undo selection').click();
  const restored=await downloaded('Download mask','selection.png');
  assert.equal(digest(restored),digest(mask));
  await button('Show image').click();
  assert.equal(await instruction.inputValue(),prompt);
  await page.getByRole('tab',{name:'Adjust',exact:true}).click();
  await button('Preview edit').click();
  await button('Save revision to Library').waitFor();
  const revised=await downloaded('Download PNG','revision.png');

  const proof=await page.evaluate(async ({original,mask,revised})=>{
    const decode=async src=>{
      const picture=await createImageBitmap(await (await fetch(src)).blob());
      const c=document.createElement('canvas');
      c.width=picture.width; c.height=picture.height;
      const ctx=c.getContext('2d'); ctx.drawImage(picture,0,0);
      picture.close();
      return ctx.getImageData(0,0,c.width,c.height).data;
    };
    const before=await decode(original);
    const selection=await decode(mask);
    const after=await decode(revised);
    let protectedPixels=0,changedOutside=0,changedInside=0,changedAlpha=0,wrongMask=0;
    for(let i=0;i<before.length;i+=4){
      const x=(i/4)%320,y=Math.floor(i/1280);
      const value=selection[i];
      const changed=[0,1,2,3].some(offset=>before[i+offset]!==after[i+offset]);
      if(selection[i+3]!==255||value!==selection[i+1]||value!==selection[i+2])wrongMask++;
      if((x<60||x>260||y<36||y>164||x===160&&y===100)&&value!==0)wrongMask++;
      if(!value){protectedPixels++;if(changed)changedOutside++}
      if(value===255&&changed)changedInside++;
      if(before[i+3]!==after[i+3])changedAlpha++;
    }
    return {protectedPixels,changedOutside,changedInside,changedAlpha,wrongMask};
  },{original,mask:'data:image/png;base64,'+mask.toString('base64'),revised:'data:image/png;base64,'+revised.toString('base64')});
  assert.equal(proof.changedOutside+proof.changedAlpha+proof.wrongMask,0);
  assert(proof.protectedPixels>39000&&proof.changedInside>21500,JSON.stringify(proof));
  await button('Save revision to Library').click();
  await link('Turn into video').waitFor();
  await capture('local-adjustment');
  await link('Turn into video').click();
  const frame=page.locator('.slot-media img').first();
  await frame.waitFor();
  proof.restored=await frame.evaluate(async img=>{
    await img.decode();
    const buffer=await (await fetch(img.src)).arrayBuffer();
    const hex=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(x=>x.toString(16).padStart(2,'0')).join('');
    return {width:img.naturalWidth,height:img.naturalHeight,sha256:hex};
  });
  proof.saved=digest(revised);
  proof.mask=digest(mask);
  assert.deepEqual(proof.restored,{width:320,height:200,sha256:proof.saved});
  await capture('adjusted-start-frame');
  assert.deepEqual(blocked,[]);
  await write('local-mask',{...proof,scope:'Source-resolution local adjustment, no model inference.'});
  console.log(width,proof.protectedPixels,'pixels protected. Alpha unchanged, Library bytes verified.');
});
