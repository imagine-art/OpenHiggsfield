// Run --render only in the end-of-session model slot, with the app built and
// the existing ComfyUI listening locally. No install requests or paid traffic.
// Without --render, recheck recorded files offline.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { checkBrowser, root } from './check-browser.mjs';
import { measureMotion, verifyMotion, videoInfo } from './video-proof-flow.mjs';

const folder = join(root, 'docs/local-runs/wan-controls');
const path = name => join(folder, name);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const source = name => join(root, 'apps/web/public/reel', name);
const first = source('amber-dunes.jpg'), last = source('violet-gate.jpg');
const voice = join(root, 'docs/local-runs/speech.wav');
const shots = ['frames', 'guide', 'extend'];
const words = [
  'Sand swirls into an arch as the afternoon sky turns violet.',
  'A silver kettle gleams beside a window. Steam rises in thin trails.',
  'Clouds sweep past the arch as the sun sets behind it.',
];
const clipModel = 'Wan 2.1 VACE · Frame control';

function verifyGraph(graph, index) {
  assert.match(graph['37'].inputs.unet_name, /(?:^|[/\\])wan2\.1_vace_1\.3B_fp16\.safetensors$/);
  assert.equal(graph['50'].class_type, 'WanVaceToVideo');
  const { width, height, length, reference_image, control_video, control_masks } = graph['50'].inputs;
  assert.deepEqual([width, height, length], [512, 288, 49]);
  assert.equal(graph['3'].inputs.seed, 137 + index);
  const text = graph['6'].inputs.text;
  assert.ok(text.includes(words[index]));
  if (!index) assert.match(text, /First half.*physically moves.*Second half.*pans smoothly/s);
  assert.equal(!!reference_image, index === 1);
  assert.equal(!!control_video, index !== 1);
  assert.equal(!!control_masks, index !== 1);
  assert.equal(!!graph.last, index === 0);
  assert.equal(!!graph['55'].inputs.audio, index === 0);
  assert.equal(graph['55'].inputs.fps, 16);
  assert.equal(graph['56'].inputs.format, 'mp4');
}

async function verifyVideo(video, file, index) {
  const info = videoInfo(file);
  assert.deepEqual([info.width, info.height, info.frames, info.audioTracks], [512, 288, 48, index === 0 ? 1 : 0]);
  assert.ok(Math.abs(info.duration - 3) < 0.04);
  const motion = await video.evaluate(measureMotion);
  verifyMotion(info, motion);
  const checks = index === 0 ? [first, last] : index === 2 ? [path('continuation.jpg')] : [];
  const measurements = await video.evaluate(async (player, images) => {
    const ctx = new OffscreenCanvas(96, 54).getContext('2d', { willReadFrequently: true });
    const errors = [];
    for (const [i, encoded] of images.entries()) {
      const image = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + encoded)).blob());
      const scale = Math.max(96 / image.width, 54 / image.height);
      const w = scale * image.width, h = scale * image.height;
      ctx.drawImage(image, (96 - w) / 2, (54 - h) / 2, w, h);
      image.close();
      const expected = ctx.getImageData(0, 0, 96, 54).data;
      await new Promise((resolve, reject) => {
        player.onseeked = resolve;
        player.onerror = reject;
        player.currentTime = i ? player.duration - 0.025 : 0.025;
      });
      ctx.drawImage(player, 0, 0, 96, 54);
      const actual = ctx.getImageData(0, 0, 96, 54).data;
      errors.push(expected.reduce((sum, component, j) => sum + Math.abs(actual[j] - component), 0) / (96 * 54 * 3));
    }
    let peak;
    if (images.length === 2) {
      const context = new OfflineAudioContext(1, 1, 24000);
      const audio = await context.decodeAudioData(await (await fetch(player.src)).arrayBuffer());
      peak = audio.getChannelData(0).reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    }
    return { errors, peak };
  }, await Promise.all(checks.map(name => readFile(name, 'base64'))));
  assert.ok(measurements.errors.every(value => value < 18), 'A locked endpoint differs substantially from its input');
  if (!index) assert.ok(measurements.peak > 0.005, 'The supplied speech was not audible');
  return { info, motion, ...measurements };
}

async function record({ page, base, button, goto }) {
  await mkdir(folder, { recursive: true });
  const origin = new URL(base).origin;
  const proxy = origin + '/wan-proof';
  const submissions = [];
  let index = -1, native, polls = 0;
  // Use a fresh browser profile, with only this one local connection.
  await page.addInitScript(url => sessionStorage.setItem('openhiggsfield.sources',
    JSON.stringify({ comfyui: { url, key: '', on: true } })), proxy);
  await page.route(proxy + '/**', async route => {
    const req = route.request(), target = new URL(req.url());
    const endpoint = target.pathname.slice('/wan-proof'.length);
    const read = req.method() === 'GET' && (/^\/(?:system_stats|object_info\/\w+|view)$/.test(endpoint) ||
      (submissions[index]?.id && endpoint === '/history/' + submissions[index].id));
    const submit = req.method() === 'POST' && endpoint === '/prompt';
    const upload = req.method() === 'POST' && endpoint === '/upload/image';
    if (!read && !submit && !upload) return route.abort();
    if (submit) {
      assert.equal(index, submissions.length, 'Duplicate render blocked');
      assert.ok(index >= 0 && index < shots.length);
      const graph = req.postDataJSON().prompt;
      verifyGraph(graph, index);
      submissions.push({ graph });
    }
    const response = await route.fetch({ url: 'http://127.0.0.1:8188' + endpoint + target.search, maxRedirects: 0 });
    assert.ok(response.ok(), endpoint + ' returned ' + response.status());
    if (submit) {
      const { prompt_id } = await response.json();
      assert.match(prompt_id, /^[\w-]+$/);
      submissions[index].id = prompt_id;
    }
    if (endpoint.startsWith('/history/')) polls++;
    if (endpoint === '/view') native = await response.body();
    await route.fulfill({ response });
  });

  const dialog = page.getByRole('dialog');
  const prompt = page.getByRole('textbox', { name: 'Prompt', exact: true });
  const attach = async (control, file) => {
    await control.click();
    await dialog.locator('input[type=file]').setInputFiles(file);
    await dialog.waitFor({ state: 'hidden' });
  };
  const slot = label => page.locator('.slot-ask').filter({ hasText: label });
  const download = async operation => {
    const [result] = await Promise.all([page.waitForEvent('download'), operation.click()]);
    return readFile(await result.path());
  };
  const report = [];
  for (index = 0; index < shots.length; index++) {
    const name = shots[index];
    native = undefined;
    polls = 0;
    const args = new URLSearchParams({ model: 'comfyui/wan-vace', duration: '3', aspect: '16:9', seed: String(137 + index) });
    if (!index) {
      args.append('move', 'dolly-in'); args.append('move', 'pan-left'); args.append('timing', 'sequence');
    }
    await goto('#/video/' + (index === 2 ? 'extend' : 'create') + '?' + args);
    await button('Model: ' + clipModel).waitFor();
    await prompt.fill(words[index]);
    if (index === 0) {
      await attach(slot('Start frame'), first);
      await attach(slot('End frame'), last);
      await attach(slot('Soundtrack'), voice);
      await button('Save draft').click();
      await button('Reopen draft').waitFor();
      await page.reload();
      await button('Reopen draft').click();
      await button('Swap frames').waitFor();
      assert.equal(await prompt.inputValue(), words[index]);
    } else if (index === 1) {
      await page.getByRole('tab', { name: 'References' }).click();
      await attach(button('Add reference pictures'), join(root, 'docs/local-runs/image.png'));
    } else {
      await attach(slot('Original clip'), path('frames.mp4'));
      await writeFile(path('continuation.jpg'), await download(button('Save frame')));
    }
    const start = Date.now();
    await button(index === 2 ? 'Generate continuation' : 'Generate').click();
    if (!index) {
      // Recover the accepted job from IndexedDB while it is still running.
      await page.waitForFunction(() => new Promise(resolve => {
        const db = indexedDB.open('openhiggsfield');
        db.onsuccess = () => {
          const rows = db.result.transaction('creations').objectStore('creations').getAll();
          rows.onsuccess = () => {
            db.result.close();
            resolve(rows.result.some(row => row.handle?.id && row.status === 'running'));
          };
        };
      }), undefined, { timeout: 60000 });
      await page.reload();
      polls = 0;
    }
    const result = page.locator('article.made .made-open').first();
    const error = page.locator('article.made-failed, .toast.bad').first();
    await page.waitForFunction(expected => document.querySelector('article.made-failed, .toast.bad') ||
      document.querySelectorAll('article.made .made-open').length === expected,
      index === 1 ? 2 : 1, { timeout: 121 * 60_000 });
    if (await error.count()) throw Error(await error.innerText());
    const seconds = (Date.now() - start) / 1000;
    assert.ok(polls > 0 && native?.length, 'Missing accepted job or output bytes');
    await result.click();
    const file = await download(dialog.getByRole('button', { name: 'Download', exact: true }));
    assert.ok(native.equals(file));
    const metadata = JSON.parse(await download(button('Save details as JSON')));
    assert.deepEqual([metadata.provider, metadata.model, metadata.seed, metadata.duration], ['comfyui', 'wan-vace', 137 + index, '3']);
    assert.equal(metadata.prompt, submissions[index].graph['6'].inputs.text);
    const measured = await verifyVideo(dialog.locator('video'), file, index);
    await writeFile(path(name + '.mp4'), file);
    await page.reload();
    await goto('#/assets?open=' + metadata.id);
    const restored = await download(dialog.getByRole('button', { name: 'Download', exact: true }));
    assert.ok(file.equals(restored));
    report.push({ ...submissions[index], ...measured, seconds, polls, file: name + '.mp4',
      hash: sha(file), native: sha(native), restored: sha(restored), reloadDuringJob: index === 0 });
  }
  assert.equal(submissions.length, shots.length);
  await goto('#/video/extend?model=comfyui/wan-vace');
  await attach(slot('Original clip'), path('frames.mp4'));
  await attach(slot('Continuation clip'), path('extend.mp4'));
  await button('Join in Editing Room').click();
  const length = page.getByRole('slider', { name: 'Playhead' });
  await length.waitFor();
  await page.reload();
  const total = Number(await length.getAttribute('aria-valuemax'));
  assert.ok(Math.abs(total - 6) < 0.12);
  await writeFile(path('measurements.json'), JSON.stringify({ report, total }, null, 2));
}

if (process.argv[2] === '--render') {
  await checkBrowser(record, [1440]);
} else {
  assert.equal(process.argv.length, 2);
  const { report, total } = JSON.parse(await readFile(path('measurements.json'), 'utf8'));
  assert.equal(report.length, shots.length);
  assert.equal(report[0].reloadDuringJob, true);
  assert.ok(Math.abs(total - 6) < 0.12);
  const browser = await chromium.launch({ channel: process.env.SCREEN_BROWSER || 'chrome', headless: true });
  try {
    const page = await browser.newPage({ offline: true });
    for (const [index, row] of report.entries()) {
      assert.equal(row.file, shots[index] + '.mp4');
      verifyGraph(row.graph, index);
      const file = await readFile(path(row.file));
      for (const key of ['hash', 'native', 'restored']) assert.equal(sha(file), row[key]);
      assert.ok(row.polls > 0 && row.seconds > 0);
      await page.evaluate(encoded => {
        const player = document.createElement('video');
        player.src = 'data:video/mp4;base64,' + encoded;
        document.body.replaceChildren(player);
      }, file.toString('base64'));
      const checked = await verifyVideo(page.locator('video'), file, index);
      assert.deepEqual(checked.info, row.info);
    }
  } finally { await browser.close(); }
}
