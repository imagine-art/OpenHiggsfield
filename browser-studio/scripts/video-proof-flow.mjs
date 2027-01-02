// UI actions shared by the offline fixture and the opt-in local clip proof.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFile, MP4BoxBuffer } from 'mp4box';

export const model = 'Wan 2.1 VACE 1.3B';
export const compact = model + ' · Compact';
export const submit = {
  action: 'submit', model: 'wan-t2v',
  prompt: 'A single bright yellow sailboat glides across a deep blue lake. Ripples trail behind the boat, sunlight sparkles on the water, steady wide shot.',
  ratio: '16:9', seconds: 3, seed: 137,
};

export function videoInfo(bytes) {
  assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
  const parser = createFile();
  let info;
  parser.onReady = value => { info = value; };
  parser.appendBuffer(MP4BoxBuffer.fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), 0));
  parser.flush();
  assert.equal(info?.videoTracks.length, 1);
  const track = info.videoTracks[0];
  return { ...track.video, frames: track.nb_samples, duration: track.duration / track.timescale,
    codec: track.codec, audioTracks: info.audioTracks.length };
}

export function verifyNative(info) {
  assert.deepEqual([info.width, info.height, info.audioTracks], [512, 288, 0]);
  assert.ok([48, 49].includes(info.frames));
  assert.ok(Math.abs(info.duration - info.frames / 16) < .04);
}

// Run this on a video element. Sample interior frames, not posters or thumbnails.
export async function measureMotion(video) {
  video.pause();
  const event = type => new Promise((resolve, reject) => {
    video.addEventListener(type, resolve, { once: true });
    video.addEventListener('error', () => reject(new Error('The clip could not be decoded.')), { once: true });
    setTimeout(() => reject(new Error('Timed out waiting for ' + type)), 12000);
  });
  if (!video.readyState) await event('loadedmetadata');
  const ctx = new OffscreenCanvas(96, 54).getContext('2d', { willReadFrequently: true });
  let before, maxChange = 0;
  const tones = new Set();
  for (const fraction of [.1, .3, .5, .7, .9]) {
    const done = event('seeked');
    video.currentTime = video.duration * fraction;
    await done;
    ctx.drawImage(video, 0, 0, 96, 54);
    const pixels = ctx.getImageData(0, 0, 96, 54).data;
    let diff = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      tones.add(pixels[i] + pixels[i + 1] + pixels[i + 2]);
      if (before) {
        for (let j = i; j < i + 3; j++) diff += Math.abs(pixels[j] - before[j]);
      }
    }
    maxChange = Math.max(maxChange, diff / (96 * 54 * 3));
    before = pixels;
  }
  return { width: video.videoWidth, height: video.videoHeight, duration: video.duration, tones: tones.size, maxChange };
}

export function verifyMotion(info, measured) {
  assert.deepEqual([measured.width, measured.height], [info.width, info.height]);
  assert.ok(Math.abs(measured.duration - info.duration) < .1);
  assert.ok(measured.maxChange > .5 && measured.tones > 20, 'The sampled clip appears static or blank.');
}

export async function makeVideo(page, url, capture, timeout) {
  const button = name => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog');
  const prompt = page.getByRole('textbox', { name: 'Prompt', exact: true });
  const download = async () => {
    const pending = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download', exact: true }).click();
    return readFile(await (await pending).path());
  };
  const controls = async () => {
    await button('Shape: 16:9').waitFor();
    await button('Length: 3 s').waitFor();
    await button('More settings').click();
    return page.getByPlaceholder('Random');
  };
  await page.goto(url + '#/gpu');
  await button('Run on your own GPU').click();
  await button('Make a video').click();
  await button('Open Video').waitFor();
  await capture('video-ready');
  await button('Open Video').click();
  await button('Model: ' + model).or(button('Model: ' + compact)).waitFor();
  const name = await button('Model: ' + compact).count() ? compact : model;
  const seed = await controls();
  await seed.fill(String(submit.seed));
  await page.keyboard.press('Escape');
  await prompt.fill(submit.prompt);
  await capture('video-prompt');
  const started = Date.now();
  await button('Generate').click();
  const result = page.locator('article.made .made-open');
  const failed = page.locator('article.made-failed, .toast.bad').first();
  await result.or(failed).first().waitFor({ timeout });
  if (await failed.count()) throw Error(await failed.innerText());
  const seconds = (Date.now() - started) / 1000;
  await result.click();
  const media = dialog.locator('video');
  const measured = await media.evaluate(measureMotion);
  await capture('video');
  const bytes = await download();
  const info = videoInfo(bytes);
  verifyMotion(info, measured);
  await page.reload();
  await page.goto(url + '#/assets');
  await button('Open ' + submit.prompt.slice(0, 60)).click();
  await media.waitFor();
  const pending = page.waitForEvent('download');
  await button('Save details as JSON').click();
  const saved = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
  for (const [key, expected] of Object.entries({ model: submit.model, modelName: name,
    provider: 'device', prompt: submit.prompt, duration: '3', seed: submit.seed,
    aspect: submit.ratio, kind: 'video', from: 'video' })) assert.equal(saved[key], expected, key);
  const restored = await download();
  assert.ok(bytes.equals(restored), 'The Library download has changed.');
  await media.evaluate(measureMotion);
  await capture('video-library');
  await page.getByRole('link', { name: 'Reuse settings', exact: true }).click();
  await button('Model: ' + name).waitFor();
  assert.equal(await prompt.inputValue(), submit.prompt);
  assert.equal(await (await controls()).inputValue(), String(submit.seed));
  await page.keyboard.press('Escape');
  return { name, seconds, bytes, info, measured, restored };
}
