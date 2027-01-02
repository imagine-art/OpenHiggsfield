// Exercise the production app with an isolated runner simulation. No model or remote service is contacted.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { selectFullImage } from './image-proof-options.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const out = process.env.STUDIO_SCREEN_DIR;
if (out) mkdirSync(out, { recursive: true });
const server = await preview({
  root: fileURLToPath(new URL('../apps/web', import.meta.url)),
  preview: { host: '127.0.0.1', port: 0, open: false }
});
const base = 'http://127.0.0.1:' + server.httpServer.address().port;
const browser = await chromium.launch({ channel: process.env.SCREEN_BROWSER || 'chrome', headless: true });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 900 : 844 } });
    page.setDefaultTimeout(8500);
    const take = async label => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth &&
        [...document.querySelectorAll('dialog')].every(d => d.scrollWidth <= d.clientWidth + 1)));
      if (out) {
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: out + '/' + label + '-' + width + '.jpg', quality: 86, animations: 'disabled' });
      }
    };
    const choice = { id: 'z-image', name: 'Z-Image Turbo', license: 'Apache-2.0', url: 'https://huggingface.co/Comfy-Org/Z-Image-Turbo', gb: 12.2 };
    const manual = { id: 'sdxl', name: 'sd_xl_base_1.0.safetensors', license: 'OpenRAIL', gb: 6.9, installed: true, url: 'https://example.org' };
    const token = 'test-only-in-memory';
    const origin = 'http://127.0.0.1:47859';
    const errors = [];
    let stage = 'space';
    let requests = 0;
    let desktop = 'install';
    let launches = 0;
    let videoStage = 'missing';
    let videoDownloads = 0;
    const send = (route, json) => route.fulfill({ json, headers: { 'Access-Control-Allow-Origin': base } });
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(({ origin, token }) => {
      window.__OPEN_STUDIO__ = { token, origin, comfy: location.origin + '/__comfy' };
    }, { origin, token });
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === base && url.pathname.startsWith('/__comfy/')) {
        if (req.method() !== 'GET') errors.push('Unexpected ComfyUI mutation');
        return send(route, { devices: [{ name: 'MPS', vram_total: 24 * 2 ** 30 }] });
      }
      if (url.origin === base) return route.continue();
      if (url.origin === origin && req.headers().authorization === 'Bearer ' + token) {
        if (url.pathname === '/status' && req.method() === 'GET') {
          const installed = stage === 'ready';
          return send(route, {
            memoryGB: 24, vramGB: 24, gpu: 'Test computer', diskGB: stage === 'space' ? 11 : 100,
            comfy: !desktop, desktop, installing: stage === 'busy' || videoStage === 'busy', progress: videoStage === 'busy' ? 42 : installed ? 100 : stage === 'busy' ? 61 : 0,
            models: installed ? [manual.name, choice.name] : [manual.name],
            recommendation: stage === 'space' ? null : { ...choice, installed }, manualOptions: [manual], reason: '',
            error: stage === 'failure' ? 'Failed verification.' : undefined
          });
        }
        if (url.pathname === '/start-comfy' && req.method() === 'POST') {
          if (desktop !== 'start' || req.postData() !== '{}') errors.push('Unexpected launch request');
          ++launches;
          if (launches === 1) return send(route, { desktop:'manual' });
          desktop = 'opening';
          return send(route, { desktop });
        }
        if (url.pathname === '/install' && req.method() === 'POST') {
          if (req.postData() !== JSON.stringify({ id: 'z-image' })) errors.push('Unexpected installation request');
          ++requests;
          stage = requests === 1 ? 'failure' : 'busy';
          return send(route, { installing: true });
        }
        if (url.pathname === '/local-video' && req.method() === 'POST') {
          const body = req.postDataJSON();
          if (body.action === 'inspect' && body.model === 'wan-t2v') return send(route, {
            model:'wan-t2v', name:'Wan 2.1 VACE 1.3B', license:'Apache-2.0', gb:11,
            installed:videoStage === 'ready', ready:videoStage === 'ready', canInstall:videoStage === 'missing'
          });
          if (body.action === 'install' && body.model === 'wan-t2v') {
            ++videoDownloads;
            videoStage = 'busy';
            return send(route, { installing:true });
          }
        }
      }
      errors.push('Blocked request ' + url.pathname);
      return route.abort();
    });
    const button = name => page.getByRole('button', { name, exact: true });
    await page.goto(base + '/#/gpu');
    await button('Use API').waitFor();
    assert.equal(await page.getByLabel('Pairing token').count(), 0);
    await take('first-start');
    await button('Run on your own GPU').click();
    await button('Make an image').click();
    const start = button('Start ComfyUI Desktop');
    await page.getByText('node runtime/setup-gpu.mjs image').waitFor();
    await button('Copy command').waitFor();
    assert.equal(await start.count(), 0);
    await take('desktop-download');
    desktop = 'manual';
    await button('Check again').click();
    await page.getByText(/Open ComfyUI separately/).waitFor();
    assert.equal(await start.count(), 0);
    desktop = 'restart';
    await button('Check again').click();
    await page.getByText(/Close the studio launcher/).waitFor();
    assert.equal(await start.count(), 0);
    desktop = 'start';
    await button('Check again').click();
    await start.waitFor();
    assert.equal(launches,0);
    await take('desktop-start');
    await start.click();
    await page.getByRole('alert').filter({hasText:'Could not open'}).waitFor();
    await start.click();
    await page.getByText(/Opening ComfyUI Desktop/).waitFor();
    assert.equal(await start.count(), 0);
    assert.equal(launches,2);
    assert.equal(requests,0);
    await take('desktop-opening');
    desktop = undefined;
    await page.getByText(/at least 14 GB/).waitFor();
    assert.equal(launches, 2);
    assert.equal(await button('Open Image').count(), 0);
    assert.equal(await button('Download model').count(), 0);
    stage = 'available';
    await button('Check again').click();
    await page.getByText(/12.2 GB download/).waitFor();
    assert.equal(requests, 0);
    await take('model-download');
    await button('Download model').click();
    await page.getByRole('alert').waitFor();
    await button('Retry download').click();
    await page.getByRole('progressbar').waitFor();
    assert.equal(await page.getByRole('progressbar').getAttribute('value'), '61');
    await take('model-progress');
    stage = 'ready';
    await button('Open Image').waitFor();
    await take('model-ready');
    await button('Open Image').click();
    await button('Model: Z-Image Turbo').waitFor();
    assert.equal(new URLSearchParams(page.url().split('?')[1]).get('model'), 'device/Z-Image Turbo');
    await selectFullImage(page);
    await take('image-full');
    for(const [aspect,size] of [['4:3','1024×768'],['3:4','768×1024'],['16:9','1024×576'],['9:16','576×1024'],['1:1','768×768']]){
      await page.getByRole('button',{name:/^Shape: /}).click();
      await page.getByRole('menuitemradio',{name:aspect,exact:true}).click();
      await button('Size: Full · '+size).waitFor();
    }
    await button('Size: Full · 768×768').click();
    await page.getByRole('menuitemradio',{name:'Draft · 512×512',exact:true}).click();
    await button('Size: Draft · 512×512').waitFor();
    assert.equal(requests, 2);
    assert.ok(await page.evaluate(t => !JSON.stringify([localStorage, sessionStorage]).includes(t), token));
    await page.goto(base + '/#/gpu');
    await button('Advanced').click();
    await button('Choose a model').click();
    await page.getByText('SDXL Base').waitFor();
    assert.equal(await page.getByText('Z-Image Turbo', { exact: true }).count(), 1);
    await page.getByText(/Manual only/).first().waitFor();
    await page.getByRole('button', { name: /Z-Image Turbo.*Open/ }).click();
    await button('Model: Z-Image Turbo').waitFor();
    await page.goto(base + '/#/gpu');
    await button('Advanced').click();
    await button('Other GPU tasks').click();
    await button('Edit a picture').click();
    await button('Open Image editor').waitFor();
    await page.getByText('Z-Image Turbo', {exact:true}).waitFor();
    await button('Open Image editor').click();
    await button('Edit it now').waitFor();
    assert.equal(new URL(page.url()).hash,'#/image-editing');
    await page.goto(base + '/#/gpu');
    await button('Run on your own GPU').click();
    await button('Make a video').click();
    await page.getByText(/11 GB download/).waitFor();
    assert.equal(videoDownloads, 0);
    await take('video-download');
    await button('Download video model').click();
    await page.getByRole('progressbar').waitFor();
    assert.equal(await page.getByRole('progressbar').getAttribute('value'), '42');
    videoStage = 'ready';
    await button('Open Video').click();
    await button('Model: Wan 2.1 VACE 1.3B').waitFor();
    await page.getByText(/One optional reference/).waitFor();
    assert.equal(new URLSearchParams(page.url().split('?')[1]).get('duration'), '3');
    assert.equal(videoDownloads, 1);
    assert.equal(requests, 2);
    await take('video-ready');
    await page.goto(base);
    await page.reload();
    await page.locator('main h1, main a').first().waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width + 'px passed desktop launch and recovery, space warning, explicit installs, retry, progress, ready, manual selection and Wan video.');
  }
} finally {
  await browser.close();
  await server.close();
}
