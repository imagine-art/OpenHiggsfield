// End-stage only. Use the built app, a local Wan VACE service on port 8188,
// and --render to allow the two local submissions and model weight downloads.
// Both the two-shot film with narration and the picture are studio-owned media.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { exportMovie, frame, number, preview } from './editor-output.mjs';
import { MODELS, RUNTIME } from '../packages/on-device/src/vendor/massless/image-models.js';

if (process.argv[2] !== '--render') throw Error('Run with --render during the approved model check.');
const movie = join(root, 'docs/animatic/last-bend.mp4');
const title = 'Selected scenes';
const prompts = ['Turn the desert into a deep blue landscape at midnight.', 'the dune in the middle'];
const ranges = [['edit', .5, 1], ['replace', 1.5, 2], ['camera', 2.5, 2.75], ['upscale', 3, 3.25]];

async function localModels(page, base) {
  const files = [RUNTIME.lib, RUNTIME.wasm, ...Object.values(MODELS.depth.files), ...Object.values(MODELS.esrgan.files)];
  await page.route(url => files.some(file => file.url === url.href), route =>
    route.request().method() === 'GET' ? route.continue() : route.abort());
  const proxy = new URL('/range-proof', base).href;
  await page.addInitScript(url => sessionStorage.setItem('openhiggsfield.sources',
    JSON.stringify({ comfyui: { url, on: true, key: '' } })), proxy);
  const ids = [];
  await page.route(proxy + '/**', async route => {
    const request = route.request();
    const target = new URL(request.url());
    const path = target.pathname.slice('/range-proof'.length);
    const read = request.method() === 'GET' && (/^\/(system_stats|object_info\/\w+|view)$/.test(path)
      || ids.some(id => path === '/history/' + id));
    const submit = request.method() === 'POST' && path === '/prompt';
    if (!(read || submit || (request.method() === 'POST' && path === '/upload/image'))) return route.abort();
    if (submit) {
      const graph = request.postDataJSON().prompt;
      assert.ok(ids.length < prompts.length, 'Unexpected additional model job');
      assert.equal(graph['50'].class_type, 'WanVaceToVideo');
      const guide = graph['50'].inputs;
      assert.deepEqual([guide.width, guide.height, guide.length], [512, 288, 9]);
      assert.deepEqual(guide.control_video, ['sourceFrames', 0]);
      assert.ok(graph['6'].inputs.text.includes(prompts[ids.length]));
      assert.deepEqual(guide.reference_image, ids.length ? ['reference', 0] : undefined);
      assert.deepEqual(guide.control_masks, ids.length ? ['whiteAreas', 0] : undefined);
    }
    const response = await route.fetch({ url: 'http://127.0.0.1:8188' + path + target.search, maxRedirects: 0 });
    assert.ok(response.ok(), path + ' returned ' + response.status());
    if (submit) {
      const { prompt_id } = await response.json();
      assert.match(prompt_id, /^[\w-]+$/);
      ids.push(prompt_id);
    }
    await route.fulfill({ response });
  });
  return ids;
}

// Compare the decoded energy envelope and level of each narration separately.
// The source is Opus, so the mixer must decode it and encode a new audio track.
async function sound(output, source) {
  const ctx = new OfflineAudioContext(2, 1, 48000);
  const decode = async video => ctx.decodeAudioData(await (await fetch(video.src)).arrayBuffer());
  const [before, after] = await Promise.all([decode(source), decode(output)]);
  const energy = (audio, i) => {
    const samples = audio.getChannelData(0);
    let sum = 0;
    for (let j = i; j < i + 960; j++) sum += samples[j] ** 2;
    return Math.sqrt(sum);
  };
  return [[.2, 3.9], [4.5, 5.9]].map(([start, end]) => {
    let xx = 0, yy = 0, xy = 0;
    for (let i = Math.round(start * 48000); i < end * 48000; i += 960) {
      const x = energy(before, i), y = energy(after, i);
      xx += x*x; yy += y*y; xy += x*y;
    }
    return { correlation: xy / Math.sqrt(xx * yy), gain: Math.sqrt(yy / xx) };
  });
}

async function compare(video, source, at) {
  await Promise.all([video.evaluate(frame, at), source.evaluate(frame, at)]);
  return video.evaluate((output, input) => {
    const ctx = new OffscreenCanvas(320, 180).getContext('2d');
    const pixels = el => { ctx.drawImage(el, 0, 0, 320, 180); return ctx.getImageData(0, 0, 320, 180).data; };
    const a = pixels(input), b = pixels(output);
    let inside = 0, outside = 0;
    for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) {
      const index = (y * 320 + x) * 4;
      for (let c = index; c < index + 3; c++) {
        const change = Math.abs(a[c] - b[c]);
        if (x >= 80 && x < 240 && y >= 45 && y < 135) inside += change;
        else outside += change;
      }
    }
    return { inside: inside / (160 * 90 * 3), outside: outside / (160 * 90 * 9) };
  }, source);
}

await checkBrowser(async context => {
  const { page, button, base, goto, write } = context;
  const jobs = await localModels(page, base);
  await goto('#/editing-room?tool=moments');
  await page.getByLabel('Name', { exact: true }).fill(title);
  await page.getByLabel('Long video file').setInputFiles(movie);
  const clips = page.locator('.clip-video');
  await clips.first().waitFor();
  await button('Find cuts').click();
  await clips.nth(1).waitFor({ timeout: 45000 });
  assert.equal(await clips.count(), 2);
  await button('Undo').click();
  assert.equal(await clips.count(), 1);

  const layers = page.locator('.moment-list button');
  for (const [index, [mode, start, end]] of ranges.entries()) {
    await button('Edit a section').click();
    await page.getByLabel('Change this section').selectOption(mode);
    await number(page, 'Section end (s)', end);
    await number(page, 'Section start (s)', start);
    if (index < prompts.length) await page.locator('.section-work textarea').fill(prompts[index]);
    if (mode === 'replace') {
      await button('Replacement picture').click();
      await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root, 'apps/web/public/reel/violet-gate.jpg'));
      await button('Replacement picture').locator('img').waitFor();
      assert.ok(await button('Render section').isDisabled());
      await page.getByLabel('I have permission to use these subjects.').check();
      await page.getByLabel('Limit the change to a box').check();
    }
    await button('Render section').click({ timeout: 30000 });
    const problem = page.locator('.section-work [role=alert]');
    await layers.nth(index).or(problem).first().waitFor({ timeout: 1800000 });
    assert.deepEqual(await problem.allTextContents(), [], mode);
    assert.ok((await layers.nth(index).textContent()).includes(start.toFixed(2) + '–' + end.toFixed(2)));
  }
  assert.equal(jobs.length, 2);
  await button('New range').click();
  await button('Relight').click();
  await number(page, 'Out (s)', 5);
  await number(page, 'In (s)', 4);
  await button('Undo').click();
  await button('Redo').click();
  const saved = await layers.allTextContents();
  assert.equal(saved.length, 5);
  await button('Save edit').click();
  await page.locator('.moment-pending').waitFor({ state: 'hidden' });
  await page.reload();
  await layers.last().waitFor();
  assert.deepEqual(await layers.allTextContents(), saved);
  await layers.first().click();
  await button('Original').click();
  await preview(page, p => p.chroma > 0);
  const { video, info } = await exportMovie(context, title, 6, true, 4);
  const input = await page.evaluateHandle(() => document.body.appendChild(
    Object.assign(document.createElement('input'), { type: 'file', hidden: true })));
  await input.setInputFiles(movie);
  const source = await input.evaluateHandle(el => Object.assign(document.createElement('video'), {
    src: URL.createObjectURL(el.files[0]), muted: true, preload: 'auto',
  }));
  const audio = await video.evaluate(sound, source);
  for (const cue of audio) assert.ok(cue.correlation > .95 && Math.abs(cue.gain - 1) < .1, JSON.stringify(cue));
  const differences = {};
  for (const at of [.25, .75, 1.25, 1.75, 2.25, 2.708, 3.125, 3.75, 4.5, 5.5])
    differences[at] = await compare(video, source, at + .001);
  for (const at of [.25, 1.25, 2.25, 3.75, 5.5])
    assert.ok(Math.max(...Object.values(differences[at])) < 5, 'Unexpected change at ' + at);
  assert.ok(differences[.75].inside > 5 && differences[4.5].inside > 5, 'Prompt or relight failed');
  assert.ok(differences[1.75].inside > 5 && differences[1.75].outside < 5, 'Check the replacement box');
  assert.ok(differences[2.708].inside > 1 && differences[3.125].inside > .1, 'Check camera and upscale');
  await write('generated-ranges', { info, audio, differences, saved });
  console.log({ info, audio, differences });
}, [1440]);
