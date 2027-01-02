import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { checkBrowser } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';

// Real speech with a known hiss and hum added. The saved file is compared with the speech before
// the noise went in, so the measurement shares no code with the cleaning.
const RATE = 48000;
const file = readFileSync(new URL('../docs/local-runs/dialogue.wav', import.meta.url));
const first = file.indexOf('data') + 8, half = (file.length - first) >> 1;
const speech = Float32Array.from({ length: half * 2 }, (_, i) => {
  const at = Math.min(half - 1, i >> 1), next = Math.min(half - 1, (i + 1) >> 1);
  return (file.readInt16LE(first + at * 2) + file.readInt16LE(first + next * 2)) / 65536;
});
let seed = 11;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const noisy = speech.map((value, i) => value + .018 * Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())
  + .012 * Math.sin(2 * Math.PI * 50 * i / RATE));

function recording() {
  const head = Buffer.alloc(44);
  head.write('RIFF'); head.writeUInt32LE(36 + noisy.length * 2, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(noisy.length * 2, 40);
  const body = Buffer.alloc(noisy.length * 2);
  noisy.forEach((value, i) => body.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), i * 2));
  return { name: 'Interview.wav', mimeType: 'audio/wav', buffer: Buffer.concat([head, body]) };
}
async function clip(page) {
  const made = await page.evaluate(async ({ sound, RATE }) => {
    const samples = new Float32Array(Uint8Array.from(atob(sound), c => c.charCodeAt(0)).buffer);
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
    video.configure({ codec: 'avc1.42001f', width: 640, height: 360, bitrate: 1e6, framerate: 10, avc: { format: 'avc' } });
    const ctx = new OffscreenCanvas(640, 360).getContext('2d');
    for (let i = 0; i < samples.length / RATE * 10; i++) {
      ctx.fillStyle = '#21414c'; ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#e8b04b'; ctx.fillRect(20 + i * 5, 140, 80, 80);
      const frame = new VideoFrame(ctx.canvas, { timestamp: i * 1e5, duration: 1e5 });
      video.encode(frame, { keyFrame: i % 10 === 0 });
      frame.close();
    }
    const audio = new AudioEncoder({ output: output(rows.audio), error });
    audio.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: 160000 });
    for (let at = 0; at < samples.length; at += 4800) {
      const data = samples.slice(at, at + 4800);
      const part = new AudioData({ timestamp: Math.round(at * 1e6 / RATE), numberOfFrames: data.length, numberOfChannels: 1, sampleRate: RATE, data, format: 'f32-planar' });
      audio.encode(part);
      part.close();
    }
    await Promise.all([video.flush(), audio.flush()]);
    return rows;
  }, { sound: Buffer.from(noisy.buffer).toString('base64'), RATE });
  const target = new ArrayBufferTarget();
  const mux = new Muxer({ target, fastStart: 'in-memory', video: { codec: 'avc', width: 640, height: 360, frameRate: 10 },
    audio: { codec: 'opus', numberOfChannels: 1, sampleRate: RATE } });
  const meta = (row, codec) => row.description && { decoderConfig: { codec, numberOfChannels: 1, sampleRate: RATE, description: Uint8Array.from(row.description).buffer } };
  for (const row of made.video) mux.addVideoChunkRaw(Uint8Array.from(row.data), row.type, row.timestamp, row.duration, meta(row, 'avc1.42001f'));
  for (const row of made.audio) mux.addAudioChunkRaw(Uint8Array.from(row.data), row.type, row.timestamp, row.duration, meta(row, 'opus'));
  mux.finalize();
  return { name: 'Interview.mp4', mimeType: 'video/mp4', buffer: Buffer.from(target.buffer) };
}

/** Decode a file in the page, line it up with the clean speech and measure what is left over. */
const measure = (page, bytes) => page.evaluate(async ({ file, clean, RATE }) => {
  const read = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer;
  const sound = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(read(file))).getChannelData(0), speech = new Float32Array(read(clean));
  const score = lag => {
    let sum = 0;
    for (let i = 5000; i < speech.length - 5000; i += 3) sum += speech[i] * (sound[i + lag] ?? 0);
    return sum;
  };
  let lag = 0, best = -Infinity;
  for (let n = -3000; n <= 3000; n += 4) { const s = score(n); if (s > best) { best = s; lag = n; } }
  for (let n = lag - 4, middle = lag; n <= middle + 4; n++) { const s = score(n); if (s > best) { best = s; lag = n; } }
  let voice = 0, rest = 0, gap = 0, count = 0;
  const level = new Float32Array(speech.length);
  for (let i = 1; i < level.length; i++) level[i] = Math.max(Math.abs(speech[i]), level[i - 1] * .9997);
  for (let i = 5000; i < speech.length - 5000; i++) {
    const value = sound[i + lag] ?? 0;
    voice += speech[i] ** 2; rest += (value - speech[i]) ** 2;
    if (level[i] < .003) { gap += value ** 2; count++; }
  }
  return { lag: lag / RATE, clarity: 10 * Math.log10(voice / rest), gaps: 10 * Math.log10(gap / count), share: count / speech.length, seconds: sound.length / RATE };
}, { file: bytes.toString('base64'), clean: Buffer.from(speech.buffer).toString('base64'), RATE });

await checkBrowser(async ({ page, goto, width, button, capture, write }) => {
  const report = {};
  for (const kind of ['audio', 'video']) {
    if (kind === 'audio') {
      await goto('#/audio/clean');
      await capture('clean-empty');
    } else {
      await button('Choose another file').click();
      await page.getByRole('tab', { name: 'Video', exact: true }).click();
    }
    const source = kind === 'audio' ? recording() : await clip(page);
    await page.locator('.clean .slot-ask').click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(source);
    await button('Remove noise').click();
    await button('Stop').click();
    await button('Remove noise').waitFor();
    await button('Remove noise').click();
    await button('Download').waitFor({ timeout: 60000 });
    await page.getByText('Saved to Library').waitFor();
    const player = page.getByLabel('Cleaned sound');
    await player.evaluate(async el => {
      if (el.readyState < 1) await new Promise(resolve => el.addEventListener('loadedmetadata', resolve, { once: true }));
      el.currentTime = 3;
    });
    await page.getByRole('tab', { name: 'Original', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[aria-label="Original sound"]')?.currentTime === 3);
    await page.getByRole('tab', { name: 'Cleaned', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[aria-label="Cleaned sound"]')?.currentTime === 3);
    await capture('clean-' + kind);
    const bytes = await downloadButton(page, button('Download'));
    const before = await measure(page, source.buffer), after = await measure(page, bytes);
    report[kind] = { before, after, words: await page.locator('.clean > [role=status]').innerText() };
    assert.ok(after.share > .05, 'The speech has no gaps to measure');
    assert.ok(after.gaps < before.gaps - 14, `Noise between words went from ${before.gaps} to ${after.gaps} dB`);
    assert.ok(after.clarity > before.clarity + 4, `Clarity went from ${before.clarity} to ${after.clarity} dB`);
    assert.ok(Math.abs(after.lag - before.lag) < .002, `The sound moved by ${after.lag - before.lag} seconds`);
    assert.ok(Math.abs(after.seconds - before.seconds) < .1, 'The length changed');
    assert.equal(bytes.toString('latin1', kind === 'audio' ? 0 : 4, kind === 'audio' ? 4 : 8), kind === 'audio' ? 'RIFF' : 'ftyp');
    console.log(width, kind, 'noise between words', before.gaps.toFixed(1), 'to', after.gaps.toFixed(1), 'dB | clarity', before.clarity.toFixed(1), 'to', after.clarity.toFixed(1), 'dB | moved', ((after.lag - before.lag) * 1000).toFixed(2), 'ms |', report[kind].words);
  }
  await write('clean-sound', report);
});
