// Turn, flip and duplicate a real layer, then read the exported pixels, the reopened file and the layer editor's copy.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const near = (pixel, want, label) => assert.ok(pixel.every((v, i) => Math.abs(v - want[i]) <= 6), `${label}: ${pixel} is not ${want}`);
const red = [255, 0, 0, 255], blue = [0, 0, 255, 255], green = [0, 255, 0, 255];

await checkBrowser(async ({ page, width, goto, button, capture, write }) => {
  const canvas = page.locator('canvas.paint-surface');
  const turn = page.getByRole('slider', { name: 'Turn', exact: true });
  /** Colours at picture positions of a PNG. */
  const read = (bytes, points) => page.evaluate(async ({ data, points }) => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
    g.drawImage(image, 0, 0);
    return { width: image.width, height: image.height, at: points.map(([x, y]) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data]) };
  }, { data: Buffer.from(bytes).toString('base64'), points });
  // 300 by 100: red on the left, blue on the right and a green top left corner, so every turn and flip looks different.
  const flag = Buffer.from(await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 100;
    const g = c.getContext('2d');
    g.fillStyle = '#f00'; g.fillRect(0, 0, 150, 100); g.fillStyle = '#00f'; g.fillRect(150, 0, 150, 100); g.fillStyle = '#0f0'; g.fillRect(0, 0, 40, 40);
    return c.toDataURL().split(',')[1];
  }), 'base64');
  await goto('#/layers');
  await page.locator('.slot-ask').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root, 'apps/web/public/reel/after-hours.avif'));
  await button('Add picture layer').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'flag.png', mimeType: 'image/png', buffer: flag });
  await button('flag.png').waitFor();
  await button('Hide Base').click();
  await button('flag.png').click();
  const save = () => downloadButton(page, button('Visible layers as one PNG'));
  const W = 1600, H = 900, X = W / 2, Y = H / 2; // The middle of the base picture.

  await button('Turn right 90°').click();
  let out = await read(await save(), [[X + 30, Y - 130], [X - 30, Y - 130], [X, Y + 130], [X - 130, Y]]);
  ['green', 'red', 'blue'].forEach((name, i) => near(out.at[i], { green, red, blue }[name], 'quarter turn ' + name));
  assert.equal(out.at[3][3], 0);
  await button('Flip top to bottom').click();
  out = await read(await save(), [[X + 30, Y + 130], [X, Y - 130]]);
  near(out.at[0], green, 'flipped corner'); near(out.at[1], blue, 'flipped end');
  await button('Undo').click(); await button('Undo').click();
  assert.equal(await turn.inputValue(), '0');

  // Drag a third of the way round. The outline and the pixels must agree.
  await button('Turn').first().click();
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const move = (degrees, options) => page.mouse.move(box.x + box.width * (X + 200 * Math.cos(degrees * Math.PI / 180)) / W,
    box.y + box.height * (Y + 200 * Math.sin(degrees * Math.PI / 180)) / H, options);
  await move(0); await page.mouse.down(); await move(15, { steps: 4 }); await move(30, { steps: 4 }); await page.mouse.up();
  assert.ok(Math.abs(Number(await turn.inputValue()) - 30) <= 1, await turn.inputValue());
  await turn.fill('30');
  await button('Flip left to right').click();
  assert.equal(await turn.inputValue(), '-30');
  await canvas.evaluate(c => c.scrollIntoView({ block: 'center' }));
  await capture('layer-turned');
  // Local positions in the mirrored flag, turned by -30 degrees.
  const local = (x, y) => { const r = -Math.PI / 6; return [X + x * Math.cos(r) - y * Math.sin(r), Y + x * Math.sin(r) + y * Math.cos(r)]; };
  const places = [local(135, -35), local(120, 30), local(-120, 0), local(0, 60), local(160, 0)];
  const check = (pixels, label) => {
    [green, red, blue].forEach((want, i) => near(pixels.at[i], want, label));
    assert.deepEqual([pixels.at[3][3], pixels.at[4][3]], [0, 0], label + ' leaves the outside clear');
  };
  const png = await save();
  check(await read(png, places), 'turned and flipped');

  // Hide part of it with a mask, which has to follow the turn.
  await button('Edit mask').click();
  await page.getByRole('slider', { name: 'Brush size', exact: true }).fill('160');
  await canvas.scrollIntoViewIfNeeded();
  const upright = await canvas.boundingBox();
  await page.mouse.move(upright.x + upright.width * .75, upright.y + upright.height * .5);
  await page.mouse.down(); await page.mouse.up();
  await button('Done masking').click();
  const hole = [local(-75, 0), local(135, -35)];
  const masked = await save();
  const cut = await read(masked, hole);
  assert.equal(cut.at[0][3], 0, 'The mask turns with the layer'); near(cut.at[1], green, 'masked layer');

  // Other programs read the upright layer pictures. Together they must show the same thing.
  const ora = await downloadButton(page, button('Layered file (.ora)'));
  const files = unzipSync(ora);
  const [, x, y] = strFromU8(files['stack.xml']).match(/name="flag.png"[^>]* x="(-?\d+)" y="(-?\d+)"/);
  const alone = await read(files['data/layer0.png'], [...hole, ...places.slice(1, 3)].map(([a, b]) => [a - x, b - y]));
  assert.equal(alone.at[0][3], 0); [green, red, blue].forEach((want, i) => near(alone.at[i + 1], want, 'OpenRaster layer'));
  await page.reload();
  const chooser = page.waitForEvent('filechooser');
  await button('Reopen studio file (.ora)').click();
  await (await chooser).setFiles({ name: 'turned.ora', mimeType: 'image/openraster', buffer: ora });
  await button('flag.png').waitFor();
  assert.equal(await turn.inputValue(), '-30');
  assert.equal(digest(await save()), digest(masked));

  await button('Edit a copy in the layer editor').click();
  const dialog = page.getByRole('dialog');
  const copy = await downloadButton(page, dialog.getByRole('button', { name: /^Download/ }), 30000);
  const moved = await read(copy, [...hole, ...places.slice(1)]);
  assert.equal(moved.at[0][3], 0, 'The layer editor keeps the mask in place');
  [green, red, blue].forEach((want, i) => near(moved.at[i + 1], want, 'layer editor'));
  await dialog.getByRole('button', { name: /Close|Back/ }).first().click();

  await button('Duplicate layer').click();
  assert.deepEqual(await page.locator('.layer-list button.grow').allTextContents(), ['flag.png copy', 'flag.png', 'Base']);
  assert.equal(await turn.inputValue(), '-30');
  await write('measured', { bytes: ora.length, angle: -30 });
  console.log(width, 'turned, flipped, masked, reopened and copied layers match');
});
