// Cut real footage to the beat of a drum loop, export the movie and measure both the picture changes and the drum hits in it.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton, frame } from './editor-output.mjs';

const rate = 44100, bpm = 107, first = .31, seconds = 18, period = 60 / bpm;
const pcm = new Float32Array(seconds * rate);
for (let t = first, seed = 9; t < seconds; t += period) for (let i = 0, at = Math.round(t * rate); i < 6000 && at + i < pcm.length; i++)
  pcm[at + i] = .9 * Math.exp(-i / 900) * ((seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1);
for (let i = 0; i < pcm.length; i++) pcm[i] += .04 * Math.sin(2 * Math.PI * 220 * i / rate);
const music = Buffer.alloc(44 + pcm.length * 2);
music.write('RIFF'); music.writeUInt32LE(music.length - 8, 4); music.write('WAVEfmt ', 8); music.writeUInt32LE(16, 16);
music.writeUInt16LE(1, 20); music.writeUInt16LE(1, 22); music.writeUInt32LE(rate, 24); music.writeUInt32LE(rate * 2, 28);
music.writeUInt16LE(2, 32); music.writeUInt16LE(16, 34); music.write('data', 36); music.writeUInt32LE(pcm.length * 2, 40);
pcm.forEach((v, i) => music.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, v))), 44 + i * 2));
const reel = n => join(root, 'apps/web/public/reel', n);

/** When the drums start and when the picture changes, read from the finished movie. */
async function measure({ data, near, source }) {
  const read = (0, eval)('(' + source + ')');
  const file = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const sound = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file.slice().buffer)).getChannelData(0);
  const hits = [];
  for (let i = 0; i < sound.length; i++) if (Math.abs(sound[i]) > .3 && (!hits.length || i / 48000 - hits.at(-1) > .3)) hits.push(i / 48000);
  const video = document.createElement('video'); video.muted = true;
  video.src = URL.createObjectURL(new Blob([file], { type: 'video/mp4' }));
  const far = (a, b) => Math.max(...a.rgb.map((n, i) => Math.abs(n - b.rgb[i])));
  const changes = [];
  for (const t of near) {
    // Halve the stretch around the expected cut until the change sits between two frames.
    let from = t - .4, to = t + .4; const a = await read(video, from), b = await read(video, to);
    if (far(a, b) < 8) throw Error('The pictures on both sides of ' + t + ' s look too similar');
    while (to - from > .01) { const mid = (from + to) / 2, f = await read(video, mid); if (far(f, a) < far(f, b)) from = mid; else to = mid; }
    changes.push((from + to) / 2);
  }
  return { hits, changes, duration: video.duration };
}

await checkBrowser(async ({ page, width, goto, button, capture, write }) => {
  const films = ['amber-dunes.mp4', 'after-hours.mp4', 'night-crossing.mp4'];
  await goto('#/assets');
  await page.getByLabel('Library files').setInputFiles(films.map(reel));
  await button('Select ' + films[2]).waitFor();
  await page.getByLabel('Library files').setInputFiles({ name: 'drums.wav', mimeType: 'audio/wav', buffer: music });
  await button('Select drums.wav').waitFor();
  for (const name of [...films, 'drums.wav']) await button('Select ' + name).click();
  await button('New edit').click();
  await page.getByLabel('Edit name').fill('Beat');
  await button('Open in Editing Room').click();
  await page.locator('.track-picture .clip').nth(2).waitFor();

  const panel = page.getByRole('region', { name: 'Cut on the beat' });
  await panel.getByRole('button', { name: 'Find the beat' }).click();
  await panel.getByText(/Steady beat at/).waitFor();
  const tempo = Number(await panel.getByLabel('Tempo (BPM)').inputValue()), start = Number(await panel.getByLabel('First beat (s)').inputValue());
  assert.ok(Math.abs(tempo - bpm) < .2 && Math.abs(start - first) < .03, `Found ${tempo} BPM from ${start} s`);
  await panel.getByRole('tab', { name: '4 beats' }).click();
  await page.locator('.beat-track').waitFor();
  for (const close of await page.locator('.toast button').all()) await close.click().catch(() => {});
  await panel.getByRole('button', { name: /^Move/ }).scrollIntoViewIfNeeded();
  await capture('edit-beat');
  await panel.getByRole('button', { name: /^Move/ }).click();
  await button('Undo').click();
  await button('Redo').click();
  await page.locator('.moment-pending').waitFor({ state: 'hidden' });
  const movie = await downloadButton(page, button('Export'), 90000);

  // The clips are about five seconds long and can only get shorter, so each cut takes the last fourth beat it can reach.
  const near = [8, 16].map(beat => first + beat * period);
  const { hits, changes, duration } = await page.evaluate(measure, { data: movie.toString('base64'), near, source: frame.toString() });
  const gaps = changes.map(t => Math.min(...hits.map(h => Math.abs(h - t))));
  console.log(width, 'tempo', tempo, 'picture changes', changes.map(t => t.toFixed(3)), 'from the nearest drum', gaps.map(t => t.toFixed(3)), 'length', duration);
  assert.ok(hits.length > 20, 'Only ' + hits.length + ' drum hits');
  assert.ok(gaps.every(g => g < .045), 'A cut is more than a frame from the beat');
  await write('measured', { tempo, start, changes, gaps, duration });
});
