// End-of-pass test. The production browser must exit before Blender is started.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';

const temp = await mkdtemp(join(tmpdir(), 'studio-check-glb-'));
const checks = [];
try {
  await checkBrowser(async ({ page, goto, capture, width }) => {
    await goto('#/image-to-3d');
    const desk = page.locator('.mesh-desk');
    const button = name => desk.getByRole('button', { name, exact: true });
    const tab = name => desk.getByRole('tab', { name, exact: true });
    const range = name => desk.getByRole('slider', { name, exact: true });
    const collect = async () => {
      await button('Export 3D').click();
      const dialog = page.getByRole('dialog', { name: 'Check your exported file' });
      await dialog.getByLabel('Exported file viewer').waitFor();
      assert.equal(await dialog.getByRole('alert').count(), 0);
      const wait = page.waitForEvent('download');
      await dialog.getByRole('button', { name: 'Download GLB' }).click();
      const download = await wait;
      const path = join(temp, width + '-' + download.suggestedFilename());
      await download.saveAs(path);
      await dialog.getByRole('button', { name: 'Close' }).click();
      const data = await readFile(path);
      assert.equal(data.toString('ascii', 0, 4), 'glTF');
      assert.equal(data.readUInt32LE(8), data.length);
      const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
      assert.ok(json.meshes.length);
      return { json, path };
    };
    await desk.getByLabel('3D workspace').waitFor();
    await capture('model3d-first');
    assert.equal(await desk.getByRole('alert').count(), 0);
    await desk.getByLabel('Workspace name').fill('Ceramic study');
    await range('Height').fill('140');
    await button('Undo').click();
    assert.equal(await range('Height').inputValue(), '100');
    await button('Redo').click();
    assert.equal(await range('Height').inputValue(), '140');
    await button('Choose texture').click();
    await page.locator('dialog input[type=file]').setInputFiles(join(root, 'apps/web/public/reel/product-shot.jpg'));
    await desk.locator('.mesh-hud').getByText(/1 texture/).waitFor();
    await tab('Animate').click();
    await desk.getByRole('combobox', { name: 'Motion' }).selectOption('bend');
    await button('Pause motion').click();
    await range('Motion position').fill('1');
    await button('Save').click();
    await page.getByText(/Find this copy under Open/).waitFor();
    await page.reload();
    await range('Joint count').waitFor();
    assert.equal(await range('Joint count').inputValue(), '5');
    assert.equal(await range('Motion position').inputValue(), '1');
    await capture('model3d-reopen');
    const { json, path } = await collect();
    assert.equal(json.skins[0].joints.length, 5);
    assert.equal(json.animations[0].channels.length, 4);
    assert.ok(json.images[0].bufferView >= 0);
    checks.push(path);
    await tab('Create').click();
    await button('Choose a picture').click();
    await page.locator('dialog input[type=file]').setInputFiles(join(root, 'apps/web/public/reel/packshots.jpg'));
    await button('Make relief').click();
    await range('Relief depth').fill('45');
    await desk.getByLabel('Workspace name').fill('Photo relief');
    const relief = await collect();
    assert.ok(relief.json.images[0].bufferView >= 0);
    await desk.getByLabel('Choose static GLB').setInputFiles(relief.path);
    await desk.locator('.mesh-hud').getByText(/Photo-relief.glb/).waitFor();
    await capture('model3d-import');
    await button('Open').click();
    await button('Ceramic study').click();
    await range('Joint count').waitFor();
    assert.equal(await desk.getByLabel('Workspace name').inputValue(), 'Ceramic study');
  });
  const mac = '/Applications/Blender.app/Contents/MacOS/Blender';
  const blender = process.env.BLENDER || (existsSync(mac) ? mac : 'blender');
  for (const file of checks) {
    execFileSync(blender, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
      '--python', join(root, 'scripts/check-model3d-blender.py'), '--', file], { stdio: 'inherit' });
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
