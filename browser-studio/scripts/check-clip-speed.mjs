// Play a talking clip at twice and at half its speed, then measure where its pictures and words ended up.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { delta, downloadButton, frame } from './editor-output.mjs';

const rate = 48000;
function wav(seconds, sample) {
  const n = seconds * rate; const file = Buffer.alloc(44 + n * 2);
  file.write('RIFF'); file.writeUInt32LE(file.length - 8, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24); file.writeUInt32LE(rate * 2, 28); file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34); file.write('data', 36); file.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) file.writeInt16LE(Math.round(32767 * sample(i / rate)), 44 + i * 2);
  return file;
}
const tone = (hz, t) => Math.sin(2 * Math.PI * hz * t);
// Three "words" with a pause of 1.6 s and one of 1 s between them. Pictures change at 2 and 4 seconds.
const words = [[.2, 1.6, 440], [3.2, 4.4, 880], [5.4, 6, 1320]];
const voice = wav(6, t => words.reduce((v, [from, to, hz]) => v + (t >= from && t < to ? .4 * tone(hz, t) : 0), 0));
const stills = ['amber-dunes.avif', 'after-hours.avif', 'night-crossing.avif'].map(n => join(root, 'apps/web/public/reel', n));

/** When each pitch is heard, from its strength in 10 ms steps. */
async function pitches(bytes, list) {
  const file = Uint8Array.from(atob(bytes), c => c.charCodeAt(0));
  const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file.buffer);
  const pcm = sound.getChannelData(0);
  return list.map(hz => {
    const heard = [];
    for (let at = 0; at + 480 <= pcm.length; at += 480) {
      let re = 0, im = 0;
      for (let i = 0; i < 480; i++) { const p = 2 * Math.PI * hz * i / 48000; re += pcm[at + i] * Math.cos(p); im += pcm[at + i] * Math.sin(p); }
      heard.push(Math.hypot(re, im) / 240);
    }
    const loud = Math.max(...heard) / 2; const on = heard.map(v => v > loud);
    const from = on.indexOf(true), to = on.lastIndexOf(true) + 1;
    return { hz, from: from / 100, to: to / 100, gaps: on.slice(from, to).filter(v => !v).length };
  });
}

await checkBrowser(async ({ page, width, goto, button, capture, write }) => {
  const slider = name => page.getByRole('slider', { name });
  const look = (bytes, times) => page.evaluate(async ({ data, times, source }) => {
    const read = (0, eval)('(' + source + ')');
    const video = document.createElement('video'); video.muted = true;
    video.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: 'video/mp4' }));
    const frames = []; for (const t of times) frames.push(await read(video, t));
    return { frames, duration: video.duration };
  }, { data: bytes.toString('base64'), times, source: frame.toString() });

  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { globalThis.playing = this; return play.call(this); };
  });
  // Make a talking clip with the studio itself, so its picture and sound share one file.
  await goto('#/assets');
  await page.getByLabel('Library files').setInputFiles(stills);
  await button('Select night-crossing.avif').waitFor();
  await page.getByLabel('Library files').setInputFiles({ name: 'voice.wav', mimeType: 'audio/wav', buffer: voice });
  for (const name of [...stills.map(s => s.split(/[\\/]/).at(-1)), 'voice.wav']) await button('Select ' + name).click();
  await button('New edit').click();
  await page.getByLabel('Edit name').fill('Talk');
  for (let i = 0; i < 2; i++) await slider(/Seconds per still/).press('ArrowLeft');
  assert.equal(await slider(/Seconds per still/).inputValue(), '2');
  await button('Open in Editing Room').click();
  const talk = await downloadButton(page, button('Export'), 90000);

  await button('Edits').click();
  await button('New edit').click();
  await page.getByText('Start with a clip or a picture').waitFor();
  const add = async (label, file) => {
    await button(label).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(file);
  };
  await add('Add clips', { name: 'talk.mp4', mimeType: 'video/mp4', buffer: talk });
  await page.locator('.track-picture .clip').waitFor();

  const speed = width === 390 ? .5 : 2; const seconds = 6 / speed;
  await page.locator('.track-picture .clip').dispatchEvent('click');
  await page.getByLabel('Speed').selectOption(String(speed));
  await page.locator('.clip-speed', { hasText: speed + '×' }).waitFor();
  await page.getByLabel('Speed').scrollIntoViewIfNeeded();
  await capture('clip-speed');
  await page.locator('.moment-pending').waitFor({ state: 'hidden' });
  await page.reload();
  await page.locator('.clip-speed').waitFor();

  await page.evaluate(() => { globalThis.playing = undefined; });
  await button('Play').click();
  await page.waitForFunction(() => globalThis.playing?.currentTime > .3, undefined, { timeout: 20000 });
  const ran = await page.evaluate(async () => {
    const video = globalThis.playing; const [from, began] = [video.currentTime, performance.now()];
    await new Promise(done => setTimeout(done, 900));
    return { rate: video.playbackRate, pitch: video.preservesPitch, measured: (video.currentTime - from) / (performance.now() - began) * 1000 };
  });
  await button('Pause').click();
  const movie = await downloadButton(page, button('Export'), 90000);
  const heard = await page.evaluate(`(${pitches})(${JSON.stringify(movie.toString('base64'))}, [440, 880, 1320])`);
  const expected = words.map(([from, to]) => [from / speed, to / speed]);
  const before = await look(talk, [.5, 3.1, 4.5]);
  const after = await look(movie, [.5, 1.9, 2.1, 3.9, 4.1, 5.8].map(t => t / speed));
  const pictures = [0, 0, 1, 1, 2, 2].map((want, i) => delta(before.frames[want], after.frames[i]));
  console.log(width, speed + '×', 'seconds', after.duration, 'heard', JSON.stringify(heard), 'frame differences', pictures.map(d => d.toFixed(1)).join(' '), 'preview', ran);
  assert.ok(delta(before.frames[0], before.frames[1]) > 8 && delta(before.frames[1], before.frames[2]) > 8, 'The test pictures look too similar');
  assert.ok(pictures.every(d => d < 5));
  assert.ok(Math.abs(after.duration - seconds) < .09);
  expected.forEach(([from, to], i) => {
    assert.ok(Math.abs(heard[i].from - from) <= .06 && Math.abs(heard[i].to - to) <= .06, JSON.stringify(heard[i]));
    assert.equal(heard[i].gaps, 0, heard[i].hz + ' Hz was interrupted');
  });
  assert.equal(ran.rate, speed); assert.equal(ran.pitch, true);
  assert.ok(Math.abs(ran.measured - speed) < speed * .2, 'The preview plays at ' + ran.measured);
  await write('measured', { speed, seconds: after.duration, heard, pictures, preview: ran });
});
