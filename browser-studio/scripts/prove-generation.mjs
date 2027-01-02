// Opt-in only. Use one mode at a time on a launcher with verified local model files.
// The routine test suite and evidence checks never start a model.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launch } from '../../runtime/launch.mjs';
import { imageSeed, selectFullImage } from './image-proof-options.mjs';

const mode = process.argv[2];
if (!['--image', '--sprite', '--speech', '--canvas', '--inspect'].includes(mode) || !process.env.COMFYUI_DIR)
  throw Error('Set COMFYUI_DIR to your shared ComfyUI folder and select --inspect, --image, --sprite, --speech or --canvas.');
process.env.STUDIO_NO_OPEN = '1';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { url, stop } = await launch({ localPort: 0 });
const name = mode.slice(2);
const sprite = mode === '--sprite';
const image = mode === '--image' || sprite;
const canvas = mode === '--canvas';
const prompt = sprite ? 'red mushroom' : image ? 'A teal enamel kettle on a pale oak worktop, warm sunlight through a round window, quiet product photograph.' :
  'The last train crossed the stone bridge just before sunrise.';
const output = fileURLToPath(new URL('../docs/local-runs/', import.meta.url));
let browser;
try {
  browser = await chromium.launch({ channel: process.env.SCREEN_BROWSER || 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(20000);
  let sent = 0;
  let submitted;
  let responseImage;
  const files = new Set();
  const issues = [];
  page.on('pageerror', error => issues.push(error.message));
  page.context().on('response', response => {
    const { pathname } = new URL(response.url());
    if (mode==='--image' && pathname==='/generate' && response.request().method()==='POST') {
      responseImage=response.json().then(data=>data.image).catch(()=>undefined);
    }
    if (pathname.startsWith('/__models/') && response.ok() && response.request().method() === 'GET') files.add(pathname);
  });
  await page.context().route('**/*', async route => {
    const req = route.request();
    const target = new URL(req.url());
    const local = target.hostname === '127.0.0.1';
    if (req.method() === 'POST' && local && target.pathname === '/local-video') {
      const data = req.postDataJSON();
      if (data.action === 'inspect' && data.model === 'wan-t2v') return route.continue();
    }
    if (req.method() === 'POST' && mode === '--image' && local && target.pathname === '/generate') {
      const body = req.postDataJSON();
      if (sent === 0 && body.provider === 'comfyui' && body.model === 'Z-Image Turbo' &&
        body.prompt === prompt && body.width === 768 && body.height === 768 && body.quality==='full' &&
        body.seed===imageSeed && !body.image && !body.mask) {
        submitted={provider:body.provider,model:body.model,width:body.width,height:body.height,quality:body.quality,seed:body.seed};
        ++sent;
        return route.continue();
      }
    } else if (local && ['GET', 'HEAD', 'OPTIONS'].includes(req.method())) return route.continue();
    issues.push('Blocked ' + req.method() + ' ' + target.pathname);
    return route.abort();
  });
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(url + '#/gpu');
  if (!sprite) await button('Run on your own GPU').click();
  if (mode === '--inspect') {
    const status = await page.evaluate(async () => {
      const { origin, token } = window.__OPEN_STUDIO__;
      const { comfy, recommendation, installing, progress, models } = await fetch(origin + '/status', { headers: { Authorization: 'Bearer ' + token } }).then(r => r.json());
      const urls = ['cmudict.dict', 'onnx/model_quantized.onnx', 'voices/af_heart.bin'];
      const audio = await Promise.all(urls.map(async file => [file, (await fetch('/__models/kokoro/' + file, { method: 'HEAD' })).status]));
      return { comfy, model: recommendation?.name, installed: recommendation?.installed, listed: models.includes('Z-Image Turbo'), installing, progress, audio };
    });
    console.log(status);
    if (status.model === 'Z-Image Turbo' && status.comfy && !status.installing) {
      await button('Make an image').click();
      await button(status.installed ? 'Open Image' : 'Download model').waitFor();
      assert.equal(await page.getByLabel('Pairing token').count(), 0);
      await mkdir(output, { recursive: true });
      await page.screenshot({ path: output + (status.installed ? 'launcher-ready.jpg' : 'launcher-check.jpg'), animations: 'disabled' });
    }
    assert.deepEqual(issues, []);
  } else {
    await mkdir(output, { recursive: true });
    if (sprite) {
      await button('Advanced').click();
      await button('Choose a model').click();
      await page.getByRole('link',{name:/Mini Pixel Art/}).click();
      await button('Model: Mini Pixel Art').waitFor();
      await button('More settings').click();
      await page.getByPlaceholder('Random').fill('137');
      await page.keyboard.press('Escape');
    } else if (image) {
      await button('Make an image').click();
      await button('Open Image').waitFor();
      await page.screenshot({ path: output + 'paired-image.jpg', animations: 'disabled' });
      await button('Open Image').click();
      await selectFullImage(page);
    } else if (canvas) {
      await button('Close').click();
      await page.goto(url + '#/canvas');
      await page.getByRole('button', { name: /Local voiceover/ }).click();
      await button('Run all').waitFor();
    } else {
      await button('Make speech').click();
      await button('Model: Kokoro · Browser voice').waitFor();
    }
    const field = page.getByRole('textbox', { name: 'Prompt', exact: true });
    const input = canvas ? await field.inputValue() : prompt;
    if (!canvas) await field.fill(input);
    if (sprite) await page.screenshot({ path: output + 'sprite-prompt.jpg', animations: 'disabled' });
    if (mode==='--image') await page.screenshot({ path: output + 'image-prompt.jpg', animations:'disabled' });
    const start = Date.now();
    await button(canvas ? 'Run all' : 'Generate').click();
    const ready = canvas ? page.getByText('3 of 3 complete', { exact: true }) : page.locator('article.made .made-open');
    const failed = page.locator('article.made-failed, .desk-progress li[data-state="failed"]').first();
    await ready.or(failed).first().waitFor({ timeout: 20 * 60 * 1000 });
    if (await failed.count()) throw Error(await failed.innerText() + ' / ' + issues.join(', '));
    const seconds = (Date.now() - start) / 1000;
    if (!canvas) await ready.click();
    const media = canvas ? page.locator('article.box audio').last() : page.locator('.viewer-media ' + (image ? 'img' : 'audio'));
    await media.waitFor();
    const dimensions = await media.evaluate(async element => {
      if (element instanceof HTMLImageElement) {
        await element.decode();
        const side = Math.min(element.naturalWidth, 64);
        const ctx = Object.assign(document.createElement('canvas'), { width: side, height: side }).getContext('2d');
        ctx.drawImage(element, 0, 0, side, side);
        const rgba = ctx.getImageData(0, 0, side, side).data;
        const tones = new Set();
        for (let i = 0; i < rgba.length; i += 4) tones.add(rgba[i] + rgba[i+1] + rgba[i+2]);
        return { width: element.naturalWidth, height: element.naturalHeight, distinctTones: tones.size };
      }
      const mix = new OfflineAudioContext(1, 24000, 24000);
      const audio = await mix.decodeAudioData(await (await fetch(element.src)).arrayBuffer());
      const samples = audio.getChannelData(0);
      let peak = 0, sum = 0;
      for (const sample of samples) { peak = Math.max(peak, Math.abs(sample)); sum += sample ** 2; }
      return { duration: audio.duration, sampleRate: audio.sampleRate, peak, rms: Math.sqrt(sum / samples.length) };
    });
    if (sprite) {
      assert.equal(sent, 0);
      assert.ok(dimensions.width === 16 && dimensions.height === 16 && dimensions.distinctTones > 4);
      assert.equal(files.size, 3);
    } else if (image) {
      assert.equal(sent, 1);
      assert.ok(dimensions.width === 768 && dimensions.height === 768 && dimensions.distinctTones > 20);
    } else {
      assert.ok(dimensions.duration > 1 && dimensions.peak > 0.01 && dimensions.rms > 0.001);
      assert.equal(files.size, 3);
      if (canvas) assert.ok(Math.abs(dimensions.peak - 10 ** (-3/20)) < 0.001);
    }
    await page.screenshot({ path: output + name + '.jpg', animations: 'disabled' });
    const download = page.waitForEvent('download');
    if (canvas) await page.getByRole('link', { name: 'Download WAV' }).last().click();
    else await page.getByRole('dialog').getByRole('button', { name: 'Download' }).click();
    const file = name + (image ? '.png' : '.wav');
    await (await download).saveAs(output + file);
    const bytes = await readFile(output + file);
    assert.equal(bytes.toString('ascii', image ? 1 : 0, 4), image ? 'PNG' : 'RIFF');
    let nativeSha256;
    if (mode==='--image') {
      const result=await responseImage;
      assert.match(result,/^data:image\/png;base64,/);
      const native=Buffer.from(result.split(',')[1],'base64');
      assert.equal(native.readUInt32BE(16),768);
      assert.equal(native.readUInt32BE(20),768);
      assert.ok(bytes.equals(native),'The user download must contain the unmodified response PNG.');
      nativeSha256=createHash('sha256').update(native).digest('hex');
    }
    await page.reload();
    if (canvas) {
      await page.getByText('3 of 3 complete', { exact: true }).waitFor();
      await page.locator('article.box audio').last().waitFor();
    }
    await page.goto(url + '#/assets');
    await page.locator('.library-item').getByRole('button', { name: 'Open ' + input.slice(0, 60), exact: true }).waitFor();
    const saved = await page.evaluate(async input => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('openhiggsfield');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return new Promise((resolve, reject) => {
        const req = db.transaction('creations').objectStore('creations').getAll();
        req.onsuccess = () => resolve(req.result.filter(row => row.status === 'done' && row.prompt === input).map(({ modelName, kind, aspect, from, seed, voice, resolution }) => ({ modelName, kind, aspect, from, seed, voice, resolution })));
        req.onerror = () => reject(req.error);
      });
    }, input);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].modelName, sprite ? 'Mini Pixel Art' : image ? 'Z-Image Turbo' : 'Kokoro · Browser voice');
    if (mode==='--image') {
      assert.equal(saved[0].resolution,'full');
      assert.equal(saved[0].aspect,'1:1');
      assert.equal(saved[0].seed,imageSeed);
      await page.locator('.library-item').getByRole('button',{name:'Open '+input.slice(0,60),exact:true}).click();
      await page.locator('.viewer-media img').evaluate(el=>el.decode());
      const restored=page.waitForEvent('download');
      await page.getByRole('dialog').getByRole('button',{name:'Download',exact:true}).click();
      assert.ok(bytes.equals(await readFile(await (await restored).path())),'Library download has changed.');
      await page.screenshot({path:output+'image-library.jpg',animations:'disabled'});
      await page.getByRole('link',{name:'Reuse settings',exact:true}).click();
      await button('Model: Z-Image Turbo').waitFor();
      await button('Shape: 1:1').waitFor();
      await button('Size: Full · 768×768').waitFor();
      assert.equal(await field.inputValue(),input);
      await button('More settings').click();
      assert.equal(await page.getByPlaceholder('Random').inputValue(),String(imageSeed));
    }
    if (sprite) {
      assert.equal(saved[0].seed, 137);
      await page.locator('.library-item').getByRole('button', { name: 'Open ' + input, exact: true }).click();
      await page.getByRole('link', { name: 'Reuse settings', exact: true }).click();
      await button('Model: Mini Pixel Art').waitFor();
      assert.equal(await field.inputValue(), input);
      await button('More settings').click();
      assert.equal(await page.getByPlaceholder('Random').inputValue(), '137');
    }
    assert.deepEqual(issues, []);
    const report = { model: sprite ? 'Mini Pixel Art L-P1' : image ? 'Z-Image Turbo' : 'Kokoro-82M v1.0 ONNX Q8', licence: sprite ? 'MIT' : 'Apache-2.0', screen: canvas ? 'Canvas' : image ? 'Image' : 'Audio',
      input, seconds, saved, files: [...files].sort(), dimensions, file, bytes: bytes.length, submitted, nativeSha256,
      sha256: createHash('sha256').update(bytes).digest('hex'), captured: new Date().toISOString() };
    await writeFile(output + name + '.json', JSON.stringify(report, null, 2) + '\n');
    console.log(report);
  }
} finally {
  await browser?.close();
  stop();
}
