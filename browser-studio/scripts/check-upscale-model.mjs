// Explicit post-coding inference check. Only pinned, verified Real-ESRGAN
// and runtime files may leave this origin. No provider requests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createFile, MP4BoxBuffer } from 'mp4box';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';
import { MODELS, RUNTIME } from '../packages/on-device/src/vendor/massless/image-models.js';

if (process.argv[2] !== '--weights') throw Error('Use --weights when model testing is allowed.');
function info(bytes) {
  const mp4 = createFile(false);
  mp4.appendBuffer(MP4BoxBuffer.fromArrayBuffer(Uint8Array.from(bytes).buffer,0),true);
  mp4.flush();
  return mp4.getInfo();
}
await checkBrowser(async ({page, goto, button, capture}) => {
  const allowed = new Set([RUNTIME.lib.url,RUNTIME.wasm.url,MODELS.esrgan.files.wasm.url]);
  const read = new Set();
  await page.route(url => allowed.has(url.href), route => {
    assert.equal(route.request().method(),'GET');
    read.add(route.request().url());
    return route.continue();
  });
  for (const kind of ['image','video']) {
    await goto('#/upscale?kind='+kind);
    const name = kind === 'image' ? 'after-hours.jpg' : 'after-hours.mp4';
    const input = join(root,'apps/web/public/reel',name);
    await page.locator('.upscale-box button.slot-ask').click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(input);
    const original = page.locator('.upscale-box .slot-media img,.upscale-box .slot-media video');
    await page.waitForFunction(() => {
      const media = document.querySelector('.upscale-box .slot-media img,.upscale-box .slot-media video');
      return media && !!(media.naturalWidth || media.videoWidth);
    });
    const [w,h] = await original.evaluate(el => [el.naturalWidth||el.videoWidth,el.naturalHeight||el.videoHeight]);
    await button('Enlarge').click();
    const download = page.locator('.upscale-bar').getByRole('button',{name:'Download',exact:true});
    await download.waitFor({timeout:1800000});
    const bytes = await downloadButton(page,download);
    if (kind === 'image') {
      assert.equal(bytes.toString('ascii',1,4),'PNG');
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[2*w,2*h]);
    } else {
      const before = info(await readFile(input)), after = info(bytes);
      const a = before.videoTracks[0], b = after.videoTracks[0];
      assert.deepEqual([b.video.width,b.video.height],[2*w,2*h]);
      assert.equal(a.nb_samples,b.nb_samples);
      assert.ok(Math.abs(a.duration/a.timescale-b.duration/b.timescale)<.04);
      assert.equal(Boolean(before.audioTracks.length),Boolean(after.audioTracks.length));
      await button('Play both').click();
      await page.waitForFunction(() => [...document.querySelectorAll('.upscale-box video')].every(el => el.currentTime>.2));
      await button('Pause').click();
      const times = await page.locator('.upscale-box video').evaluateAll(els => els.map(el => el.currentTime));
      assert.ok(Math.abs(times[0]-times[1])<.1);
    }
    await page.locator('.upscale-box [aria-label="Compare before and after"]').press('End');
    await capture('upscale-'+kind+'-result');
    await button('Undo').click();
    await original.waitFor();
    await button('Redo').click();
    await page.getByRole('button',{name:/^(Save|Update) draft$/}).click();
    await page.getByText('Draft saved in this browser.').waitFor();
    await page.reload();
    await button('Reopen draft').click();
    assert.ok(bytes.equals(await downloadButton(page,download)));
  }
  assert.ok(read.has(MODELS.esrgan.files.wasm.url));
},[1440]);
