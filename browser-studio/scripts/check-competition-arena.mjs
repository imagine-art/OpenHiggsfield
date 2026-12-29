// Browser verification for the final pass. No account, model, or uploads to a provider.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {checkBrowser, root} from './check-browser.mjs';
const reel = file => join(root, 'apps/web/public/reel', file);
await checkBrowser(async ({ page, goto, route, capture, button, link }) => {
  await goto('#/arena');
  await page.getByRole('heading', { name: 'Arena', exact: true }).waitFor();
  await capture('arena');
  for (const [kind, label] of [['image','Image'], ['video','Video'], ['code-to-video','Code to video']]) {
    await page.locator('.arena-tiles a').filter({ hasText: label }).first().click();
    await route('#/arena/' + kind);
    await page.getByRole('heading', { name: label + ' arena' }).waitFor();
    await capture('arena-' + kind);
    await page.getByRole('tab', { name: 'My files' }).click();
    const extension = kind === 'image' ? '.jpg' : '.mp4';
    for (const [n,file] of [[1,'after-hours'],[2,'night-crossing']]) {
      await page.getByLabel('Model ' + n).fill('Candidate ' + n);
      await page.getByLabel('Result ' + n).setInputFiles(reel(file + extension));
    }
    await button('Compare').click();
    const duel = page.locator('.arena-duel');
    await duel.waitFor();
    assert.doesNotMatch(await duel.innerText(), /Candidate/);
    if (kind !== 'image') {
      assert(await button('A is better').isDisabled());
      await duel.locator('video').evaluateAll(clips => Promise.all(clips.map(c => { c.muted=true;return c.play(); })));
    }
    await capture('arena-' + kind + '-blind');
    await button('A is better').click();
    await duel.getByText(/Vote saved/).waitFor();
    await page.reload();
    await duel.getByText(/Vote saved/).waitFor();
    assert.match(await duel.innerText(), /Candidate 1/);
    assert.equal(await page.locator('.arena-table > div').count(), 2);
    assert.equal(await button('A is better').count(), 0);
    await capture('arena-' + kind + '-reveal');
    await link('← Arena').click();
    await route('#/arena');
  }
});
