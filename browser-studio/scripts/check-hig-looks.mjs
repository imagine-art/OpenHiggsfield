import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { root } from './check-browser.mjs';

export const photos = ['headshot', 'older'].map(name => join(root, 'apps/web/public/reel', name + '.jpg'));
export async function checkSheet(page, button, originals) {
  const [download] = await Promise.all([page.waitForEvent('download'), button('Export sheet').click()]);
  const archive = unzipSync(await readFile(await download.path()));
  const details = JSON.parse(strFromU8(archive['details.json']));
  const html = strFromU8(archive['index.html']);
  assert.equal(details.files.length, originals.length);
  for (const [i,path] of details.files.entries()) {
    assert.deepEqual(Buffer.from(archive[path]), await readFile(originals[i]));
    assert.ok(html.includes('src="' + path + '"'));
  }
  assert.ok(html.includes(details.name));
  return details;
}
