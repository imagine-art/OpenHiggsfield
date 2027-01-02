// Operate on a studio-rendered JPEG. Exact area uses the bundled PatchMatch
// worker. Every external fetch is blocked by the production browser harness.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { strFromU8, unzipSync } from 'fflate';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';

const digest = buffer => createHash('sha256').update(buffer).digest('hex');
async function measure(page, buffer) {
  return page.evaluate(async encoded => {
    const pixels = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([pixels], { type: 'image/png' }));
    const { width, height } = image;
    const g = new OffscreenCanvas(width, height).getContext('2d');
    g.drawImage(image, 0, 0);
    image.close();
    const data = g.getImageData(0, 0, width, height).data;
    let clear = 0, opaque = 0, translucent = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (!data[i]) clear++;
      else if (data[i] === 255) opaque++;
      else translucent++;
    }
    return { width, height, clear, opaque, translucent };
  }, Buffer.from(buffer).toString('base64'));
}

await checkBrowser(async ({ page, width, goto, button, write, capture }) => {
  const canvas = page.locator('canvas.paint-surface');
  const tab = name => page.getByRole('tab', { name, exact: true });
  const range = name => page.getByRole('slider', { name, exact: true });
  const control = name => page.getByLabel(name, { exact: true });
  const drag = async (a, b) => {
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const p = ([x, y]) => [box.x + box.width * x, box.y + box.height * y];
    await page.mouse.move(...p(a));
    await page.mouse.down();
    if (b) await page.mouse.move(...p(b), { steps: 8 });
    await page.mouse.up();
  };
  const download = name => downloadButton(page, button(name));
  const order = () => page.locator('.layer-list button.grow').allTextContents();
  const open = async buffer => {
    const chooser = page.waitForEvent('filechooser');
    await button('Reopen studio file (.ora)').click();
    await (await chooser).setFiles({ name: 'test.ora', mimeType: 'image/openraster', buffer });
  };
  await goto('#/layers');
  await page.locator('.slot-ask').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root, 'apps/web/public/reel/after-hours.avif'));
  await tab('Exact area').click();
  await button('Paint').click();
  for (let i = 0; i < 3; i++) await range('Brush size').press('PageUp');
  await drag([.342, .642]);
  await capture('selection');
  await button('Lift object and fill hole').click();
  await button('Object 1').waitFor({ timeout: 30000 });
  await control('Layer name').fill('Hub & cap');
  await drag([.342, .642], [.675, .59]);
  await range('Scale').press('PageUp');
  await range('Opacity').press('PageDown');
  await button('Edit mask').click();
  await button('View mask').click();
  await drag([.1, .5], [.9, .5]);
  await tab('Restore pixels').click();
  await drag([.48, .5]);
  await capture('mask');
  await button('Done masking').click();
  await button('Hide Base').click();
  await button('Add text').click();
  await control('Text').fill('NIGHT RUN');
  await control('Text colour').fill('#ff4a90');
  await drag([.5, .5], [.5, .22]);
  await button('Lower Text').click();
  assert.deepEqual(await order(), ['Hub & cap', 'Text', 'Base']);
  await canvas.evaluate(c => c.scrollIntoView({ block: 'center' }));
  await capture('stack');
  const png = await download('Visible layers as one PNG');
  const zip = unzipSync(await download('Separate PNGs (.zip)'));
  const ora = await download('Layered file (.ora)');
  const files = unzipSync(ora);
  assert.equal(strFromU8(files.mimetype), 'image/openraster');
  assert.equal(digest(files['mergedimage.png']), digest(png));
  const xml = strFromU8(files['stack.xml']);
  assert.match(xml, /Hub &amp; cap.*opacity="0.9".*name="Text".*name="Base".*visibility="hidden"/);
  const meta = JSON.parse(strFromU8(files['openhiggsfield/scene.json']));
  const [wheel, text, base] = meta.layers;
  assert.equal(wheel.mask.length, 2);
  assert.deepEqual(wheel.mask.map(m => m.tool), ['eraser', 'brush']);
  assert.ok(wheel.x > 700 && wheel.scale > 1);
  assert.deepEqual(text.type, { words: 'NIGHT RUN', colour: '#ff4a90' });
  assert.equal(base.visible, false);
  assert.deepEqual(Object.keys(zip), ['1-hub-cap.png', '2-text.png', '3-base.png']);
  const visible = await measure(page, png);
  const source = await measure(page, zip['3-base.png']);
  const before = await measure(page, files['openhiggsfield/source0.png']);
  const after = await measure(page, files['data/layer0.png']);
  assert.equal(source.opaque, source.width * source.height);
  assert.ok(visible.clear > 600000 && visible.opaque > 1000 && visible.translucent > 10000);
  assert.ok(after.clear / after.width ** 2 > before.clear / before.width ** 2 + .04);

  await page.reload();
  await open(ora.subarray(0, 128));
  await page.getByText(/Open a complete layered file/).waitFor();
  await open(ora);
  await button('Hub & cap').waitFor();
  assert.deepEqual(await order(), ['Hub & cap', 'Text', 'Base']);
  assert.equal(await control('Text').inputValue(), 'NIGHT RUN');
  assert.equal(await control('Text colour').inputValue(), '#ff4a90');
  assert.ok(await button('Show Base').isVisible());
  const reopened = await download('Visible layers as one PNG');
  assert.equal(digest(reopened), digest(png));
  await control('Text').fill('DAY RUN');
  assert.notEqual(digest(await download('Visible layers as one PNG')), digest(png));
  await button('Hub & cap').click();
  assert.equal(await range('Opacity').inputValue(), '90');
  assert.equal(Number(await range('Scale').inputValue()), wheel.scale * 100);
  await button('Edit mask').click();
  await button('Clear mask').click();
  await button('Done masking').click();
  const restored = await measure(page, (unzipSync(await download('Separate PNGs (.zip)')))['1-hub-cap.png']);
  const masked = await measure(page, zip['1-hub-cap.png']);
  assert.ok(restored.translucent > masked.translucent + 500);
  await button('Show Base').click();
  const opaque = await measure(page, await download('Visible layers as one PNG'));
  assert.equal(opaque.opaque, opaque.width * opaque.height);
  await canvas.evaluate(c => c.scrollIntoView({ block: 'center' }));
  await capture('reopened');
  await write('layers', { visible, before, after, masked, restored, opaque, order: await order(), identicalPNG: digest(reopened), editableBytes: ora.length });
  console.log(width, 'Layers round trip', visible, 'pixels recovered', masked.clear - restored.clear);
});
