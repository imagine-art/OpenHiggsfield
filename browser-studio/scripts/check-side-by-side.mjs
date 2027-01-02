// Put clips with known colours, lengths and tones side by side, export and measure every part of the movie.
import assert from 'node:assert/strict';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { checkBrowser } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';

const RED = [200, 30, 30], YELLOW = [200, 200, 30], BLUE = [30, 60, 200], GREEN = [30, 200, 90], PINK = [200, 30, 200];
// Each clip changes colour every second. The first is over before the second.
const clips = [{ name: 'First', colours: [RED, YELLOW], hz: 500 }, { name: 'Second', colours: [BLUE, GREEN, PINK], hz: 1500 }];

async function source(page, { name, colours, hz }) {
  const made = await page.evaluate(async ({ colours, hz }) => {
    const list = { video: [], audio: [] }, take = kind => (chunk, meta) => {
      const bytes = new Uint8Array(chunk.byteLength), d = meta?.decoderConfig?.description; chunk.copyTo(bytes);
      list[kind].push({ data: Array.from(bytes), type: chunk.type, timestamp: chunk.timestamp, duration: chunk.duration,
        description: d && Array.from(new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength)) });
    };
    const ctx = new OffscreenCanvas(640, 360).getContext('2d'), failed = error => { throw error; };
    const video = new VideoEncoder({ output: take('video'), error: failed });
    video.configure({ codec: 'avc1.42001f', width: 640, height: 360, bitrate: 2e6, framerate: 30, avc: { format: 'avc' } });
    for (let n = 0; n < colours.length * 30; n++) {
      ctx.fillStyle = `rgb(${colours[Math.floor(n / 30)]})`; ctx.fillRect(0, 0, 640, 360);
      const picture = new VideoFrame(ctx.canvas, { timestamp: Math.round(n * 1e6 / 30), duration: 33333 });
      video.encode(picture, { keyFrame: n % 30 === 0 }); picture.close();
    }
    const audio = new AudioEncoder({ output: take('audio'), error: failed });
    audio.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 96000 });
    const data = Float32Array.from({ length: colours.length * 48000 }, (_, i) => .3 * Math.sin(2 * Math.PI * hz * i / 48000));
    const sound = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: data.length, numberOfChannels: 1, timestamp: 0, data });
    audio.encode(sound); sound.close();
    await Promise.all([video.flush(), audio.flush()]); video.close(); audio.close();
    return list;
  }, { colours, hz });
  const target = new ArrayBufferTarget();
  const mux = new Muxer({ target, fastStart: 'in-memory', video: { codec: 'avc', width: 640, height: 360, frameRate: 30 }, audio: { codec: 'opus', sampleRate: 48000, numberOfChannels: 1 } });
  const meta = (p, codec) => p.description && { decoderConfig: { codec, sampleRate: 48000, numberOfChannels: 1, description: Uint8Array.from(p.description).buffer } };
  for (const p of made.video) mux.addVideoChunkRaw(Uint8Array.from(p.data), p.type, p.timestamp, p.duration, meta(p, 'avc1.42001f'));
  for (const p of made.audio) mux.addAudioChunkRaw(Uint8Array.from(p.data), p.type, p.timestamp, p.duration, meta(p, 'opus'));
  mux.finalize();
  return { name: name + '.mp4', mimeType: 'video/mp4', buffer: Buffer.from(target.buffer) };
}

/** The colour in the middle of each half, and which tone is heard, at each moment. */
async function measure({ data, moments, down }) {
  const file = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const video = Object.assign(document.createElement('video'), { muted: true, src: URL.createObjectURL(new Blob([file], { type: 'video/mp4' })) });
  await new Promise((done, fail) => { video.onloadeddata = done; video.onerror = () => fail(Error('The movie does not play')); });
  const { videoWidth: w, videoHeight: h, duration } = video, g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  let pcm; try { pcm = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file.slice().buffer)).getChannelData(0); } catch { pcm = undefined; }
  const seen = [];
  for (const t of moments) {
    await new Promise(done => { video.onseeked = () => requestAnimationFrame(() => requestAnimationFrame(done)); video.currentTime = t; });
    g.drawImage(video, 0, 0);
    const colours = [.25, .75].map(p => Array.from(g.getImageData(Math.round(w * (down ? .5 : p)), Math.round(h * (down ? p : .5)), 1, 1).data.slice(0, 3)));
    const tones = pcm && [500, 1500].map(hz => { let re = 0, im = 0; const from = Math.round(t * 48000);
      for (let i = 0; i < 4800; i++) { const a = 2 * Math.PI * hz * i / 48000; re += (pcm[from + i] ?? 0) * Math.cos(a); im += (pcm[from + i] ?? 0) * Math.sin(a); } return +(Math.hypot(re, im) / 2400).toFixed(2); });
    seen.push({ t, colours, tones });
  }
  return { w, h, duration, seen };
}
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 28);

await checkBrowser(async ({ page, width, goto, button, capture, write }) => {
  await goto('#/video/side-by-side');
  for (const clip of clips) {
    await button('Add clips').click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(await source(page, clip));
    await page.getByLabel('Name on the picture').nth(clips.indexOf(clip)).waitFor();
  }
  await page.getByLabel('Sound', { exact: true }).selectOption({ label: '2 · Second' });
  await page.waitForTimeout(600);
  const preview = await page.locator('.beside-view canvas').evaluate(c => { const g = c.getContext('2d'); return [.25, .75].map(p => Array.from(g.getImageData(c.width * p, c.height / 2, 1, 1).data.slice(0, 3))); });
  assert.ok(near(preview[0], RED) && near(preview[1], BLUE), 'The preview shows ' + JSON.stringify(preview));
  await capture('side-by-side');

  const report = [];
  const make = async (moments, wanted, tones, seconds, down = false) => {
    await button('Make video').click();
    await button('Download').waitFor({ timeout: 60000 });
    const movie = await downloadButton(page, button('Download'));
    const got = await page.evaluate(measure, { data: movie.toString('base64'), moments, down });
    report.push(got);
    assert.ok(Math.abs(got.duration - seconds) < .07, `It lasts ${got.duration} s instead of ${seconds}`);
    got.seen.forEach((s, i) => {
      assert.ok(near(s.colours[0], wanted[i][0]) && near(s.colours[1], wanted[i][1]), `At ${s.t} s: ${JSON.stringify(s.colours)}`);
      if (tones) s.tones.forEach((v, n) => assert.ok(Math.abs(v - tones[n]) < .06, `Tones at ${s.t} s: ${s.tones}`));
    });
  };
  // Each picture changes at a whole second, so look just before and after.
  await make([.5, .95, 1.05, 2.5], [[RED, BLUE], [RED, BLUE], [YELLOW, GREEN], [YELLOW, PINK]], [0, .3], 3);
  await page.getByLabel('When a clip ends first').selectOption({ label: 'Start again' });
  await page.getByLabel('Start at (s)').nth(1).fill('0.5');
  await page.getByLabel('Sound', { exact: true }).selectOption({ label: '1 · First' });
  await page.getByRole('tab', { name: 'Column' }).click();
  await make([.45, .55, 1.95, 2.2], [[RED, BLUE], [RED, GREEN], [YELLOW, PINK], [RED, PINK]], [.3, 0], 2.5, true);
  await page.getByText('Saved to Library').waitFor();
  await write('side-by-side', report);
  console.log(width, report.map(r => `${r.w} × ${r.h}, ${r.duration.toFixed(2)} s, ${r.seen.length} moments right`).join(' | '));
});
