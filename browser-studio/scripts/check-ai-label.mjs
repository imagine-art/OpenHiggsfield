// Downloads pictures and a clip from Library with and without the AI label, and compares what they show.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';

const out = process.env.STUDIO_SCREEN_DIR;
const clip = await readFile(join(root, 'apps/web/public/reel/after-hours.mp4'));
const MADE = 'digitalsourcetype/trainedAlgorithmicMedia', MIXED = 'digitalsourcetype/compositeWithTrainedAlgorithmicMedia';
await checkBrowser(async ({ page, goto, button, capture, width }) => {
  const dialog = page.getByRole('dialog');
  const close = () => dialog.getByRole('button', { name: 'Close', exact: true }).click();
  const download = async () => {
    const pending = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download', exact: true }).click();
    return readFile(await (await pending).path());
  };
  await goto('#/assets');
  const pictures = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 321, height: 200 }), g = canvas.getContext('2d');
    for (let x = 0; x < 321; x += 7) { g.fillStyle = `hsl(${x} 80% 50% / ${x % 2 ? 1 : .4})`; g.fillRect(x, x % 50, 7, 120); }
    return Promise.all(['png', 'jpeg', 'webp'].map(async type => {
      const blob = await new Promise(done => canvas.toBlob(done, 'image/' + type, .9));
      return [type, [...new Uint8Array(await blob.arrayBuffer())]];
    }));
  });
  const files = [...pictures.map(([type, data]) => ({ name: 'take.' + type, mimeType: 'image/' + type, buffer: Buffer.from(data) })),
    { name: 'take.mp4', mimeType: 'video/mp4', buffer: clip }];
  await page.getByLabel('Library files').setInputFiles(files);
  await page.waitForFunction(() => document.querySelectorAll('.library-item').length === 4);
  await button('Dismiss').click();
  const shown = (data, type) => page.evaluate(async ([data, type]) => {
    const blob = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type });
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    const paint = (source, w, h) => { canvas.width = w; canvas.height = h; g.drawImage(source, 0, 0); };
    let length;
    if (type.startsWith('image/')) { const image = await createImageBitmap(blob); paint(image, image.width, image.height); }
    else {
      const video = Object.assign(document.createElement('video'), { src: URL.createObjectURL(blob), muted: true });
      await new Promise((done, fail) => { video.onloadeddata = done; video.onerror = () => fail(Error('The clip does not open')); });
      // A moment late in the file shows that the whole clip can still be reached.
      await new Promise(done => { video.onseeked = () => video.requestVideoFrameCallback ? setTimeout(done, 200) : done(); video.currentTime = video.duration * .8; });
      paint(video, video.videoWidth, video.videoHeight); length = video.duration;
    }
    const hash = await crypto.subtle.digest('SHA-256', g.getImageData(0, 0, canvas.width, canvas.height).data);
    return [canvas.width, canvas.height, length, [...new Uint8Array(hash)].join()].join(' ');
  }, [data.toString('base64'), type]);

  const label = dialog.getByLabel('Label for this file'), toggle = dialog.getByRole('switch', { name: 'Label AI files when downloading' });
  await button('Open take.png').click();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  assert.ok((await download()).equals(files[0].buffer), 'changed a file while the label was off');
  await toggle.click();
  assert.equal(await label.inputValue(), 'none');
  await dialog.getByText('The studio has no record of AI in this file.').waitFor();
  assert.ok((await download()).equals(files[0].buffer), 'labelled a file without a record of AI');
  await close();
  await page.reload();
  for (const [i, file] of files.entries()) {
    await button('Open ' + file.name).click();
    const edited = i % 2;
    await label.selectOption(edited ? 'edited' : 'generated');
    await page.waitForFunction(() => !document.querySelector('dialog')?.innerText.includes('no record of AI'));
    if (!i) await capture('ai-label');
    const saved = await download();
    assert.ok(saved.toString('latin1').includes(edited ? MIXED : MADE), file.name + ' has no label');
    assert.equal(await shown(saved, file.mimeType), await shown(file.buffer, file.mimeType), file.name + ' looks different');
    if (out) await writeFile(join(out, width + '-' + file.name), saved);
    await close();
  }
  console.log(width, 'four formats labelled, decoded content unchanged');
});
