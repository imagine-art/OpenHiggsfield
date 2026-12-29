// Deferred local inference proof. Requires a production build, a private
// ComfyUI at 127.0.0.1:8188 with Wan 2.1 VACE installed and an exclusive slot.
// Only sends this studio's original procedural examples. Never uses paid keys.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createFile, MP4BoxBuffer } from 'mp4box';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton, frame, delta } from './editor-output.mjs';

const mode = process.argv[3];
if (process.argv[2] !== '--local' || !['motion','animation'].includes(mode))
  throw Error('After coding, use --local motion or --local animation with the shared VACE model ready.');

function inspect(bytes) {
  const file = createFile(false);
  file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(Uint8Array.from(bytes).buffer,0),true);
  file.flush();
  return file.getInfo();
}
await checkBrowser(async ({page,base,goto,button,capture,write})=>{
  const motion = mode === 'motion';
  const address = base+'local-motion';
  const graphs = [];
  const nodes = new Set(['KSampler','CLIPTextEncode','VAEDecode','UNETLoader','CLIPLoader','VAELoader',
    'WanVaceToVideo','LoadImage','ModelSamplingSD3','CreateVideo','SaveVideo','LoadVideo',
    'GetVideoComponents','ImageToMask','TrimVideoLatent','ImageFromBatch']);
  // Forward to the existing loopback service only. Refuse custom nodes, extra
  // submissions, model downloads and any change to other users' jobs.
  await page.route(address+'/**',async route=>{
    const req = route.request();
    const path = req.url().slice(address.length);
    if (req.method()==='POST' && path==='/prompt') {
      const graph = req.postDataJSON().prompt;
      graphs.push(graph);
      if (graphs.length > (motion?2:1) || graph['50']?.class_type!=='WanVaceToVideo' ||
          Object.values(graph).some(n=>!nodes.has(n.class_type)) ||
          !graph['37']?.inputs.unet_name.endsWith('wan2.1_vace_1.3B_fp16.safetensors')) return route.abort();
    } else if (req.method()==='POST' ? path!=='/upload/image' :
        req.method()!=='GET' || !/^\/(system_stats$|object_info\/\w+$|history\/[\w-]+$|view\?)/.test(path)) return route.abort();
    const response = await route.fetch({url:'http://127.0.0.1:8188'+path,maxRedirects:0,timeout:90000});
    await route.fulfill({response});
  });
  await page.addInitScript(url=>{
    sessionStorage.setItem('openhiggsfield.sources',JSON.stringify({comfyui:{url,key:'',on:true,remember:false}}));
  },address);
  await goto(motion?'#/genjutsu':'#/genkai');
  const upload = async (label,path) => {
    await button(label).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,path));
  };
  const seek = async time=>{
    await page.getByLabel('Preview position').evaluate((range,t)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(range,String(t));
      range.dispatchEvent(new Event('input',{bubbles:true}));
    },time);
    await page.waitForFunction(t=>{
      const clip=document.querySelector('video[aria-label="Original clip"]');
      return !clip.seeking && Math.abs(clip.currentTime-t)<.01;
    },time);
  };
  await button('Studio turn').click();
  await button('Find cuts').click();
  await button('Find cuts again').waitFor({timeout:90000});
  const remove=page.getByRole('button',{name:/^Remove cut at /});
  while (await remove.count()) await remove.first().click();
  await upload('Add reference pictures','apps/web/public/reel/figurine.jpg');
  if (motion) {
    await page.getByLabel('What to change').selectOption('object');
    await button('Mark centre').click();
    await seek(1); await button('Hide from here').click();
    await seek(2); await button('Cut here').click(); await button('Mark centre').click();
    await button('Follow motion').click();
    await button('Follow again').waitFor({timeout:90000});
  } else await button('Paper layers').click();
  await page.getByRole('tab',{name:'Replace',exact:true}).click();
  await upload('Select replacement recording','docs/local-runs/dialogue.wav');
  await button('Save draft').click();
  await button('Reopen draft').waitFor();
  await page.reload();
  await page.getByLabel('Original clip').waitFor();
  assert(await button('Make video').isDisabled());
  await page.getByRole('checkbox',{name:/permission/}).check();
  await capture(mode+'-ready');
  await button('Make video').click();
  const save = button('Download MP4');
  await save.or(page.locator('.performance [role=alert]')).waitFor({timeout:90*60_000});
  assert.deepEqual(await page.locator('.performance [role=alert]').allTextContents(),[]);
  assert.equal(graphs.length,motion ? 2 : 1);
  for(const graph of graphs) {
    const controls=graph['50'].inputs;
    assert.deepEqual(controls.control_video,['sourceFrames',0]);
    assert.equal(Boolean(controls.control_masks),motion);
    assert.deepEqual(controls.reference_image,['reference',0]);
    if (!motion) assert.match(graph['6'].inputs.text,/Cut paper/);
    assert.equal(controls.length%4,1);
    assert(controls.length<=81);
  }
  const bytes = await downloadButton(page,save);
  const info=inspect(bytes);
  const movie=info.videoTracks[0];
  assert.equal(info.audioTracks.length,1);
  assert.equal(Math.min(movie.video.width,movie.video.height),480);
  const source=page.getByLabel('Original clip'), result=page.getByLabel('Finished clip');
  const length=await source.evaluate(v=>v.duration);
  assert(Math.abs(movie.duration/movie.timescale-length)<.05);
  const changes=[];
  for (const t of [0,1.5,2]) changes.push(delta(await source.evaluate(frame,t),await result.evaluate(frame,t)));
  if (motion) {
    assert(changes[1]<3,'Hidden section should keep the source');
    assert(Math.max(changes[0],changes[2])>changes[1],'Marked sections should change more than the hidden section');
  } else assert(Math.max(...changes)>1,'The selected look did not change the video');
  await capture(mode+'-finished');
  await write(mode+'-timing',{length,changes,frames:movie.nb_samples,audioTracks:info.audioTracks.length,submissions:graphs.length});
  await page.reload();
  assert(bytes.equals(await downloadButton(page,save)),'Reopening the draft changed the file');
},[1440]);
