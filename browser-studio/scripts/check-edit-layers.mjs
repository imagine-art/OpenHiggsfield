// Put a logo and a talking clip over a film, arrange them on the preview, then measure the exported movie.
import assert from 'node:assert/strict';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { checkBrowser } from './check-browser.mjs';
import { downloadButton, frame } from './editor-output.mjs';

const RATE = 48000, COLOURS = ['#e02020', '#20b020', '#2040e0', '#d0c020'];
/** Four seconds: one colour and one tone each second, so a frame or a sound from the wrong moment shows. */
async function talking(page) {
  const made = await page.evaluate(async ({ RATE, COLOURS }) => {
    const rows = { video: [], audio: [] };
    const output = list => (chunk, meta) => {
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      const config = meta?.decoderConfig?.description;
      list.push({ data: Array.from(bytes), type: chunk.type, timestamp: chunk.timestamp, duration: chunk.duration,
        description: config ? Array.from(new Uint8Array(ArrayBuffer.isView(config) ? config.buffer : config)) : undefined });
    };
    const error = e => { throw e; };
    const video = new VideoEncoder({ output: output(rows.video), error });
    video.configure({ codec: 'avc1.42001f', width: 640, height: 360, bitrate: 1e6, framerate: 30, avc: { format: 'avc' } });
    const ctx = new OffscreenCanvas(640, 360).getContext('2d');
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = COLOURS[Math.floor(i / 30)];
      ctx.fillRect(0, 0, 640, 360);
      const shot = new VideoFrame(ctx.canvas, { timestamp: Math.round(i * 1e6 / 30), duration: Math.round(1e6 / 30) });
      video.encode(shot, { keyFrame: i % 30 === 0 });
      shot.close();
    }
    const audio = new AudioEncoder({ output: output(rows.audio), error });
    audio.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: 128000 });
    for (let at = 0; at < 4 * RATE; at += 4800) {
      const data = Float32Array.from({ length: 4800 }, (_, i) => .3 * Math.sin(2 * Math.PI * 500 * (1 + Math.floor((at + i) / RATE)) * (at + i) / RATE));
      const part = new AudioData({ timestamp: Math.round(at * 1e6 / RATE), numberOfFrames: 4800, numberOfChannels: 1, sampleRate: RATE, data, format: 'f32-planar' });
      audio.encode(part);
      part.close();
    }
    await Promise.all([video.flush(), audio.flush()]);
    return rows;
  }, { RATE, COLOURS });
  const target = new ArrayBufferTarget();
  const mux = new Muxer({ target, fastStart: 'in-memory', video: { codec: 'avc', width: 640, height: 360, frameRate: 30 }, audio: { codec: 'opus', numberOfChannels: 1, sampleRate: RATE } });
  const meta = (row, codec) => row.description && { decoderConfig: { codec, numberOfChannels: 1, sampleRate: RATE, description: Uint8Array.from(row.description).buffer } };
  for (const row of made.video) mux.addVideoChunkRaw(Uint8Array.from(row.data), row.type, row.timestamp, row.duration, meta(row, 'avc1.42001f'));
  for (const row of made.audio) mux.addAudioChunkRaw(Uint8Array.from(row.data), row.type, row.timestamp, row.duration, meta(row, 'opus'));
  mux.finalize();
  return { name: 'Talking.mp4', mimeType: 'video/mp4', buffer: Buffer.from(target.buffer) };
}
/** A picture of one colour. The logo is see-through on its right half. */
const painted = async (page, name, fill, half) => ({ name, mimeType: 'image/png', buffer: Buffer.from(await page.evaluate(async ([fill, half]) => {
  const canvas = new OffscreenCanvas(320, half ? 160 : 180);
  const g = canvas.getContext('2d');
  g.fillStyle = fill; g.fillRect(0, 0, half ? 160 : 320, 180);
  return Array.from(new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()));
}, [fill, half])) });

const look = (node, points) => {
  const w = node.videoWidth || node.width, h = node.videoHeight || node.height;
  const g = new OffscreenCanvas(w, h).getContext('2d');
  g.drawImage(node, 0, 0);
  return points.map(([x, y]) => Array.from(g.getImageData(Math.round(x * w), Math.round(y * h), 1, 1).data.slice(0, 3)));
};
const near = (got, want, what) => assert.ok(got.every((v, i) => Math.abs(v - want[i]) < 30), `${what} is ${got}, not ${want}`);
const GREY = [96, 96, 96], LOGO = [255, 255, 255], rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

await checkBrowser(async ({ page, width, goto, button, capture, write }) => {
  const choose = async (label, file) => {
    await button(label).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(file);
  };
  const slide = (label, value) => page.locator('.layer-tools').getByLabel(label, { exact: true }).fill(String(value));
  await goto('#/editor');
  await page.reload();
  await goto('#/assets');
  await page.getByLabel('Library files').setInputFiles(await painted(page, 'Film.png', 'rgb(96 96 96)'));
  await button('Select Film.png').click();
  await button('New edit').click();
  await button('Open in Editing Room').click();
  await page.locator('.track-picture .clip').click();
  await page.locator('.edit-props').getByLabel('Length', { exact: true }).fill('6');
  await choose('Add a picture layer', await painted(page, 'Logo.png', '#fff', true));
  await page.locator('.clip-layer', { hasText: 'Logo.png' }).waitFor();
  await choose('Add a video layer', await talking(page));
  const clip = page.locator('.clip-layer', { hasText: 'Talking.mp4' });
  await clip.waitFor();
  // Two seconds of the clip, from its second second on, starting one second into the film.
  await page.getByLabel('Start (s)').fill('1');
  await page.getByLabel('Start (s)').press('Tab');
  await slide('Starts inside the file at', 1);
  await slide('Length', 2);
  await page.locator('.layer-tools').getByRole('tab', { name: 'Circle' }).click();
  await slide('Size', 40);

  // Drag it on the preview to the middle of the left half.
  await page.locator('.ruler').focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 36; i++) await page.keyboard.press('ArrowRight');
  const box = page.getByRole('button', { name: 'Move Talking.mp4' });
  await box.waitFor();
  const stage = await page.getByLabel('Preview').boundingBox(), from = await box.boundingBox();
  const start = [from.x + from.width / 2, from.y + from.height / 2], end = [stage.x + stage.width * .3, stage.y + stage.height * .5];
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move((start[0] + end[0]) / 2, (start[1] + end[1]) / 2);
  await page.mouse.move(...end);
  await page.mouse.up();
  const after = await box.boundingBox();
  assert.ok(Math.hypot(after.x + after.width / 2 - end[0], after.y + after.height / 2 - end[1]) < 4, 'The outline left the pointer');
  assert.ok(Math.abs(after.width - stage.width * .4) < 4, `The outline is ${after.width} wide on a preview of ${stage.width}`);
  await page.locator('.moment-pending').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelector('canvas[aria-label=Preview]').getAttribute('aria-busy') === 'false');
  // Middle of the circle, just outside it but inside its square, and both halves of the logo.
  const points = [[.3, .5], [.12, .18], [.82, .15], [.92, .15]];
  const preview = await page.getByLabel('Preview').evaluate(look, points);
  const expected = [rgb(COLOURS[1]), GREY, LOGO, GREY];
  expected.forEach((want, i) => near(preview[i], want, 'Preview point ' + i));
  await box.scrollIntoViewIfNeeded();
  await capture('edit-layers');

  await page.reload();
  await clip.waitFor();
  await page.locator('.moment-pending').waitFor({ state: 'hidden' });
  const movie = await downloadButton(page, button('Export'), 60000);
  await page.evaluate(async bytes => {
    const video = Object.assign(document.createElement('video'), { muted: true, id: 'made', src: URL.createObjectURL(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], { type: 'video/mp4' })) });
    document.body.append(video);
    await new Promise(resolve => video.addEventListener('loadeddata', resolve, { once: true }));
  }, movie.toString('base64'));
  const seen = {};
  for (const [t, middle] of [[.5, GREY], [1.2, rgb(COLOURS[1])], [1.9, rgb(COLOURS[1])], [2.1, rgb(COLOURS[2])], [2.9, rgb(COLOURS[2])], [3.1, GREY]]) {
    await page.locator('#made').evaluate(frame, t);
    seen[t] = await page.locator('#made').evaluate(look, points);
    [middle, GREY, LOGO, GREY].forEach((want, i) => near(seen[t][i], want, `Movie at ${t} s, point ${i}`));
  }
  const sound = await page.evaluate(async bytes => {
    const pcm = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(Uint8Array.from(atob(bytes), c => c.charCodeAt(0)).buffer)).getChannelData(0);
    const level = (hz, t) => {
      let re = 0, im = 0;
      for (let i = 0; i < 4800; i++) { const v = pcm[Math.round(t * 48000) - 2400 + i] ?? 0; re += v * Math.cos(2 * Math.PI * hz * i / 48000); im += v * Math.sin(2 * Math.PI * hz * i / 48000); }
      return Math.hypot(re, im) / 2400;
    };
    return [.5, 1.5, 2.5, 3.5].map(t => [500, 1000, 1500, 2000].map(hz => Math.round(level(hz, t) * 100) / 100));
  }, movie.toString('base64'));
  [[0, 0, 0, 0], [0, .3, 0, 0], [0, 0, .3, 0], [0, 0, 0, 0]].forEach((want, i) => want.forEach((v, j) =>
    assert.ok(Math.abs(sound[i][j] - v) < .05, `Sound ${i}, tone ${j} is ${sound[i][j]}, not ${v}`)));
  await write('edit-layers', { preview, seen, sound });
  console.log(width, 'preview, 6 movie frames and 4 moments of sound are right. Tones:', JSON.stringify(sound));
});
