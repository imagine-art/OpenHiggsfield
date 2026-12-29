// Run only in an approved local model slot after building the studio.
// Put ComfyUI's output/loras on its extra LoRA search path before this test.
// Supply a fresh directory of 10–30 authorized photos and a licensed base.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser } from './check-browser.mjs';

const { IDENTITY_PHOTOS: folder, IDENTITY_BASE: checkpoint, IDENTITY_FAMILY: family, IDENTITY_PERMISSION: permission } = process.env;
if (!folder || !checkpoint || !['sd15', 'sdxl'].includes(family) || permission !== 'yes')
  throw Error('Set IDENTITY_PHOTOS, IDENTITY_BASE, IDENTITY_FAMILY (sd15 or sdxl) and IDENTITY_PERMISSION=yes only with permission to train and render these portraits.');
const photos = (await readdir(folder)).filter(name => /\.(?:png|webp|jpe?g)$/i.test(name)).map(name => join(folder, name));
assert(photos.length >= 10 && photos.length <= 30);
const server = 'http://127.0.0.1:8188';
await checkBrowser(async ({ page, goto, button }) => {
  const prompts = [];
  let uploads = 0;
  await page.route(server + '/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'POST' && path === '/upload/image') uploads++;
    if (req.method() === 'POST' && path === '/prompt') {
      if (prompts.length >= 2) return route.abort();
      prompts.push(req.postDataJSON().prompt);
    }
    return route.continue();
  });
  await page.addInitScript(url => sessionStorage.setItem('openhiggsfield.sources',
    JSON.stringify({ comfyui: { on: true, key: '', url, remember: false } })), server);
  await goto('#/image?train=1');
  const modal = page.getByRole('dialog', { name: 'Train an identity' });
  await button('Check training support').click();
  await modal.getByLabel(/Base model/).selectOption(checkpoint);
  await modal.getByLabel('Confirm the model family').selectOption(family);
  await button('Use example description').click();
  await modal.locator('input[type=file]').setInputFiles(photos);
  await modal.getByText('Check the center crops before training.').waitFor({ timeout: 60000 });
  const start = button('Train on ' + photos.length + ' pictures');
  assert(await start.isDisabled());
  assert.equal(uploads, 0);
  await modal.getByRole('checkbox').check();
  await start.click();
  await modal.getByText('Identity saved. Make a picture to check the result.').waitFor({ timeout: 3600000 });
  assert.equal(uploads, photos.length);
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].base.inputs.ckpt_name, checkpoint);
  await page.reload();
  const options = modal.getByLabel('Your identities');
  await options.selectOption({ index: 1 });
  await button('Make a portrait').click();
  await modal.getByText('Picture saved in Library.').waitFor({ timeout: 600000 });
  assert.equal(prompts.length, 2);
  assert.equal(prompts[1].base.inputs.ckpt_name, checkpoint);
  assert.match(prompts[1].identity.inputs.lora_name, /RinT7_300_steps_\d+_\.safetensors$/);
  const img = modal.getByRole('img', { name: /Latest portrait/ });
  assert(await img.evaluate(async el => { await el.decode(); return el.naturalWidth === 512 && el.naturalHeight === 512; }));
}, [1440]);
