// Check that the exact composition on screen survives reload and is exported at the playhead.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createFile, MP4BoxBuffer } from 'mp4box';
import { checkBrowser, root } from './check-browser.mjs';
import { delta, downloadButton, frame } from './editor-output.mjs';

await checkBrowser(async ({ page, button, goto, capture }) => {
  await goto('#/motion-design');
  const tab = name => page.getByRole('tab', { name, exact:true });
  const slider = name => page.getByRole('slider', { name, exact:true });
  const canvas = page.getByLabel('Motion preview');
  const pixels = () => canvas.evaluate(async el => {
    await document.fonts.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return el.toDataURL('image/png').split(',')[1];
  });
  await tab('Logo').click();
  await button('Upload your logo').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root, 'apps/web/public/reel/after-hours.jpg'));
  await button('Change Upload your logo').waitFor();
  await page.getByRole('textbox', {name:'Headline'}).fill('The night ride');
  await slider('Duration').fill('4');
  const fps = page.getByLabel('Frame rate', {exact:true});
  await fps.selectOption('30');
  await slider('Preview position').fill('80');
  await tab('Layers').click();
  await button('Chart or logo').click();
  await page.locator('.md-form button:enabled').filter({hasText:'Save frame'}).waitFor();
  const before = await pixels();
  await slider('Position X').fill('20');
  const after = await pixels();
  assert.notEqual(before, after);
  await button('Undo').click();
  assert.equal(await pixels(), before);
  await button('Redo').click();
  assert.equal(await pixels(), after);
  await button('Save draft').click();
  await page.getByText('Draft saved here').waitFor();
  await page.reload();
  await page.locator('.md-form button:enabled').filter({hasText:'Save frame'}).waitFor();
  assert.equal(await tab('Layers').getAttribute('aria-selected'), 'true');
  assert.equal(await button('Chart or logo').getAttribute('aria-pressed'), 'true');
  assert.equal(await slider('Position X').inputValue(), '20');
  assert.equal(await slider('Preview position').inputValue(), '80');
  assert.equal(await fps.inputValue(), '30');
  assert.equal(await pixels(), after);
  await capture('motion-resume');
  const png = await downloadButton(page, button('Save frame'));
  const samePixels = await canvas.evaluate(async (el, encoded) => {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], {type:'image/png'}));
    try {
      if (bitmap.width !== el.width || bitmap.height !== el.height) return false;
      const ctx = new OffscreenCanvas(el.width,el.height).getContext('2d');
      ctx.drawImage(bitmap,0,0);
      const exported = ctx.getImageData(0,0,el.width,el.height).data;
      const expected = el.getContext('2d').getImageData(0,0,el.width,el.height).data;
      return exported.every((value, index) => value === expected[index]);
    } finally { bitmap.close(); }
  }, png.toString('base64'));
  assert.ok(samePixels, 'Downloaded frame differs from the edited preview');

  const expected = await canvas.evaluate(frame);
  const bytes = await downloadButton(page, button('Render video'), 90000);
  const file = createFile(false);
  file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(Uint8Array.from(bytes).buffer, 0), true);
  file.flush();
  const track = file.getInfo().videoTracks[0];
  assert.equal(track.nb_samples, 120);
  assert.equal(track.duration / track.timescale, 4);
  assert.deepEqual([track.video.width,track.video.height], [1280,720]);
  await page.locator('.md-page article.made .made-open:has(video)').click();
  const dialog = page.getByRole('dialog');
  const video = dialog.locator('video');
  const start = await video.evaluate(frame, 0);
  const edited = await video.evaluate(frame, 80/30);
  assert.ok(delta(edited, start) > 2, 'Missing title or logo entrance');
  assert.ok(delta(edited, expected) < 5, 'Movie differs from the edited frame');
  const copy = await downloadButton(page, dialog.getByRole('button', {name:'Download', exact:true}));
  assert.ok(copy.equals(bytes), 'Saved movie differs from the download');
});
