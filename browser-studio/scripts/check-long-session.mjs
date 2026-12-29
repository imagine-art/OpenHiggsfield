// End-stage only. Run one device at a time against the built studio.
// LONG_VIDEO=/path/to/video.mp4 node scripts/check-long-session.mjs --desktop
// ANDROID_SERIAL=... node scripts/check-long-session.mjs --phone
// For the phone use a dedicated physical Android with USB debugging and Chrome
// already open. Choose the same local file on the phone when prompted. No file
// transfer via DevTools and no simulated viewport count as a phone run.
// Use a 9–10 minute, >100 MiB MP4 with AAC and colourful footage near halfway.
// Set LONG_HEAP_MB to enforce the chosen JS heap budget for this device.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview as serve } from 'vite';
import { checkBrowser, root } from './check-browser.mjs';
import { delta, frame, number, preview } from './editor-output.mjs';

const { LONG_VIDEO, LONG_HEAP_MB, ANDROID_SERIAL } = process.env;
const mode = process.argv[2];
assert.ok(mode === '--desktop' || mode === '--phone', 'Choose --desktop or --phone');
const phone = mode === '--phone';
assert.ok(phone ? ANDROID_SERIAL : LONG_VIDEO, phone ? 'Set ANDROID_SERIAL' : 'Set LONG_VIDEO');
const budget = LONG_HEAP_MB === undefined ? Infinity : Number(LONG_HEAP_MB);
assert.ok(budget > 0, 'Invalid LONG_HEAP_MB');
const mib = bytes => Math.round(bytes / 1048576 * 10) / 10;

async function session({ page, base, write }) {
  const button = name => page.getByRole('button', { name, exact: true });
  const progress = page.getByRole('button', { name: /% · Stop/ });
  const failed = page.locator('.long-interrupted');
  const clips = page.locator('.track-picture .clip-video');
  const ruler = page.getByRole('slider', { name: 'Playhead' });
  const title = 'Long session ' + Date.now();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const started = Date.now();
  const samples = [];
  const sample = async stage => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const heap = metrics.find(x => x.name === 'JSHeapUsedSize')?.value;
    const storage = await page.evaluate(() => navigator.storage.estimate());
    assert.ok(heap > 0 && Number.isFinite(storage.usage));
    assert.ok(heap <= budget * 1048576, 'JS heap exceeded ' + budget + ' MiB');
    samples.push({ stage, seconds: Math.round((Date.now() - started) / 1000),
      heapMiB: mib(heap), storageMiB: mib(storage.usage) });
  };
  // Capture only size, before the editor resets the native file input.
  await page.addInitScript(() => document.addEventListener('change', e => {
    if (e.target.matches('input[aria-label="Long video file"]'))
      window.longInputBytes = e.target.files[0]?.size;
  }, true));
  await page.goto(base + '#/editing-room');
  await button('Export').waitFor();
  if (phone) {
    assert.match(await page.evaluate(() => navigator.userAgent), /Android.*Mobile/);
    await button('Edits').click();
    await page.getByText('New edit', { exact: true }).click();
    await page.waitForURL(/#\/(?:editing-room|editor)\/[^/]+$/);
  }
  await page.getByLabel('Name', { exact: true }).fill(title);
  await sample('before input');
  if (phone) {
    await button('Add a long video').scrollIntoViewIfNeeded();
    console.log('On the connected phone tap Add a long video and choose the long MP4.');
  } else await page.getByLabel('Long video file').setInputFiles(LONG_VIDEO, { timeout: 120000 });
  const problem = page.locator('.long-video [role=alert]');
  await clips.first().or(problem).waitFor({ timeout: 240000 });
  assert.deepEqual(await problem.allTextContents(), []);
  const bytes = await page.evaluate(() => window.longInputBytes);
  assert.ok(bytes > 100 * 1048576, 'Choose a source over 100 MiB');
  const duration = Number(await ruler.getAttribute('aria-valuemax'));
  assert.ok(duration >= 540 && duration <= 600.05, 'Choose a nine to ten minute video');
  const cut = Math.floor(duration / 2);
  await sample('imported');
  await number(page, 'Jump to (s)', duration > 590 ? 588 : Math.floor(duration) - 5);
  await preview(page, () => true);
  await number(page, 'Jump to (s)', cut);
  await button('Cut here (S)').click();
  await clips.nth(1).waitFor();
  await button('Undo').click();
  assert.equal(await clips.count(), 1);
  await button('Redo').click();
  await clips.nth(1).waitFor();
  await button('Moments').click();
  await button('Colour').click();
  const grey = await preview(page, data => data.chroma < 2 && data.rgb[0] > 5);
  await button('Original').click();
  await preview(page, data => data.chroma > 5);
  await button('Edited').click();
  const at = Number(await ruler.getAttribute('aria-valuenow'));
  assert.equal(at, cut + 1.5);
  await button('Save edit').click();
  await page.locator('.moment-pending').waitFor({ state: 'hidden' });
  await sample('edited');

  // Interrupt after frames have actually been written. The draft, view and
  // recovery notice must survive losing the whole document during encoding.
  await button('Export').click();
  await page.getByRole('button', { name: /^[1-9]\d*% · Stop/ }).or(failed).waitFor({ timeout: 180000 });
  assert.equal(await failed.count(), 0, 'Export failed before the interruption');
  await sample('encoding');
  await page.reload();
  await failed.waitFor({ timeout: 30000 });
  assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), title);
  assert.equal(await clips.count(), 2);
  assert.equal(await page.locator('.clip-moment').count(), 1);
  assert.equal(Number(await ruler.getAttribute('aria-valuenow')), at);
  assert.equal(await page.getByLabel('Zoom', { exact: true }).inputValue(), '14');
  await preview(page, data => data.chroma < 2 && delta(grey, data) < 2);
  await sample('recovered');
  await button('Export').click();
  await progress.waitFor();
  const deadline = Date.now() + 2 * 60 * 60 * 1000;
  while (await progress.isVisible()) {
    assert.ok(Date.now() < deadline, 'Export did not finish within two hours');
    await sample('retry');
    await progress.waitFor({ state: 'hidden', timeout: 5000 }).catch(e => {
      if (e.name !== 'TimeoutError') throw e;
    });
  }
  assert.equal(await failed.count(), 0, 'Retry did not finish');
  await sample('exported');
  await page.reload();
  await clips.nth(1).waitFor();
  assert.equal(await failed.count(), 0, 'Completed export still marked as interrupted');

  // Read the saved video in-place. Avoid copying the film back into the test
  // process or retaining full frames while sampling the start, middle and end.
  await page.goto(base + '#/assets');
  await button('Open ' + title).click();
  const movie = page.getByRole('dialog').locator('video');
  const middle = await movie.evaluate(frame, at);
  const metadata = await movie.evaluate(video => {
    const stream = video.captureStream();
    const audio = stream.getAudioTracks().length;
    stream.getTracks().forEach(track => track.stop());
    return { width: video.videoWidth, height: video.videoHeight, duration: video.duration, audio };
  });
  assert.equal(metadata.audio, 1);
  assert.deepEqual([metadata.width, metadata.height], [1920, 1080]);
  assert.ok(Math.abs(metadata.duration - duration) < .1, 'Output length changed');
  assert.ok(middle.chroma < 3 && delta(middle, grey) < 8, 'Missing colour edit');
  for (const time of [.5, cut - 1, cut + 4, duration - 1]) {
    const view = await movie.evaluate(frame, time);
    if (Math.abs(cut - time) <= 4) assert.ok(view.chroma > 5, 'Greyscale leaked outside the edit');
  }
  await sample('decoded');
  const result = { device: phone ? 'Android' : 'desktop', sourceMiB: mib(bytes), metadata,
    peakJSHeapMiB: Math.max(...samples.map(s => s.heapMiB)), samples };
  console.log(JSON.stringify(result));
  await write?.('long-session', result);
  await cdp.detach();
}

async function physicalPhone() {
  const adb = (...args) => execFileSync('adb', ['-s', ANDROID_SERIAL, ...args], { encoding: 'utf8' }).trim();
  assert.doesNotMatch(ANDROID_SERIAL, /^emulator-/);
  for (const key of ['ro.kernel.qemu', 'ro.boot.qemu']) assert.notEqual(adb('shell', 'getprop', key), '1');
  assert.ok(adb('shell', 'getprop', 'ro.product.model'));
  const prefix = '/OpenHiggsfield/';
  const server = await serve({ root: join(root, 'apps/web'), base: prefix,
    preview: { host: '127.0.0.1', port: 0, open: false } });
  const port = server.httpServer.address().port;
  let browser, page, debug, reversed = false;
  const errors = [];
  try {
    adb('reverse', '--no-rebind', 'tcp:' + port, 'tcp:' + port);
    reversed = true;
    debug = adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
    assert.match(debug, /^\d+$/);
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + debug);
    page = await browser.contexts()[0].newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('crash', () => errors.push('Phone tab crashed'));
    const base = 'http://127.0.0.1:' + port + prefix;
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await page.bringToFront();
    await session({ page, base });
    assert.deepEqual(errors, []);
  } finally {
    await page?.close().catch(() => {});
    await browser?.close().catch(() => {});
    await server.close();
    if (debug) adb('forward', '--remove', 'tcp:' + debug);
    if (reversed) adb('reverse', '--remove', 'tcp:' + port);
  }
}
if (phone) await physicalPhone();
else await checkBrowser(session, [1440]);
