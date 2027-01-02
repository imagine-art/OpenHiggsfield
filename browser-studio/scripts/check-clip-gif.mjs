// Turn a real clip into GIFs, read them back with the browser's own decoder and compare every frame with the source.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton, frame } from './editor-output.mjs';

const clip = join(root, 'apps/web/public/reel/night-crossing.mp4');
/** Each decoded frame next to the moment of the clip that it should show. */
async function compare({ gif, times, source }) {
  const read = (0, eval)('(' + source + ')');
  const decoder = new ImageDecoder({ data: Uint8Array.from(atob(gif), c => c.charCodeAt(0)), type: 'image/gif' });
  await decoder.tracks.ready;
  const { frameCount, repetitionCount } = decoder.tracks.selectedTrack;
  const video = document.querySelector('video') ?? Object.assign(document.createElement('video'), { muted: true });
  video.src = URL.createObjectURL(await (await fetch('/OpenHiggsfield/reel/night-crossing.mp4')).blob());
  let at = 0, worst = 0, sum = 0, width = 0, height = 0;
  for (let n = 0; n < frameCount; n++) {
    const { image } = await decoder.decode({ frameIndex: n });
    width = image.displayWidth; height = image.displayHeight;
    const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0); const made = ctx.getImageData(0, 0, width, height).data;
    await read(video, times[Math.min(times.length - 1, Math.round(at * times.length))]);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(video, 0, 0, width, height);
    const want = ctx.getImageData(0, 0, width, height).data;
    let off = 0; for (let i = 0; i < want.length; i++) if (i % 4 < 3) off += Math.abs(want[i] - made[i]);
    off /= width * height * 3; worst = Math.max(worst, off); sum += off;
    at += image.duration / 1e6 / (times.length * times.step); image.close();
  }
  return { frameCount, repeats: repetitionCount, width, height, seconds: at * times.length * times.step, worst, mean: sum / frameCount };
}
await checkBrowser(async ({ page, width, goto, button, capture, write }) => {
  await goto('#/video/gif');
  await page.locator('.clip-gif .slot-ask').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(clip);
  await page.getByLabel('The chosen part of your clip').waitFor();
  const set = async (name, value) => { await page.getByLabel(name, { exact: true }).fill(String(value)); };
  await set('Start', 1); await set('Length', 2);
  await page.getByRole('tab', { name: 'Small' }).click();
  await capture('clip-gif-choose');
  const results = [];
  for (const [speed, step, playback] of [['14 fps', .07, 'Repeat'], ['10 fps', .1, 'Back and forth']]) {
    await page.getByRole('tab', { name: speed }).click();
    await page.getByRole('tab', { name: playback }).click();
    await button('Make GIF').click();
    await button('Download GIF').waitFor({ timeout: 60000 });
    const gif = await downloadButton(page, button('Download GIF'));
    const count = Math.round(2 / step);
    let times = Array.from({ length: count }, (_, i) => 1 + (i + .5) * 2 / count);
    if (playback !== 'Repeat') times = [...times, ...times.slice(1, -1).reverse()];
    const result = await page.evaluate(`(async () => { const times = ${JSON.stringify(times)}; times.step = ${step}; return (${compare})({ gif: ${JSON.stringify(gif.toString('base64'))}, times, source: ${JSON.stringify(frame.toString())} }); })()`);
    results.push({ playback, bytes: gif.length, ...result });
    assert.deepEqual([result.width, result.height, result.repeats], [320, 180, Infinity]);
    assert.ok(Math.abs(result.seconds - times.length * step) < .001, 'It lasts ' + result.seconds);
    assert.ok(result.worst < 9, `A frame is ${result.worst} levels from the clip`);
  }
  for (const close of await page.locator('.toast button').all()) await close.click().catch(() => {});
  await capture('clip-gif-result');
  await page.getByText('Saved to Library').waitFor();
  await write('clip-gif', results);
  console.log(width, results.map(r => `${r.playback}: ${r.frameCount} frames, ${r.seconds.toFixed(2)} s, ${(r.bytes / 1e6).toFixed(2)} MB, colour off by ${r.mean.toFixed(1)} on average and ${r.worst.toFixed(1)} at worst`).join(' | '));
});
