// Signed-in controls are based on public guides. Capture these widths for visual
// comparison at the final review. Never follow live store destinations.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';

await checkBrowser(async ({page,goto,button,capture,write})=>{
  const frame = page.frameLocator('iframe[title="Interactive preview"]');
  const canvas = frame.locator('canvas');
  const title = page.getByLabel('Title',{exact:true});
  const storage = page.getByText('Saved in this browser',{exact:false});
  const stable = async () => {
    await storage.waitFor();
    await button('Record preview').waitFor();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Record preview'&&!b.disabled));
    const check = await canvas.evaluate(async node=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      let isolated = false;
      try { void parent.document.title; } catch { isolated = true; }
      return {opaque:self.origin==='null',isolated,painted:node.getContext('2d').getImageData(0,0,1,1).data[3]===255};
    });
    assert.equal(check.isolated,true);
    assert.equal(check.opaque,true);
    assert.equal(check.painted,true);
  };
  async function download(control) {
    const [file] = await Promise.all([page.waitForEvent('download'),control.click()]);
    return readFile(await file.path(),'utf8');
  }
  await goto('#/playable');
  await stable();
  await capture('playable');
  await page.getByLabel('Destination',{exact:true}).fill('https://store.example.org/app');
  await page.getByLabel('Send to',{exact:true}).selectOption('mraid');
  assert.match(await download(button('Download page')),/mraid\.open/);
  await page.getByLabel('Send to',{exact:true}).selectOption('meta');
  const ad = await download(button('Download page'));
  assert.match(ad,/FbPlayableAd\.onCTAClick/);
  assert.doesNotMatch(ad,/window\.open|store\.example/);
  await goto('#/supercomputer/marketplace/games');
  await button('Runner').click();
  await title.fill('Track line');
  await button('Undo').click();
  assert.equal(await title.inputValue(),'Coast relay');
  await button('Redo').click();
  assert.equal(await title.inputValue(),'Track line');
  await button('Choose Token').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/packshots.jpg'));
  await button('Remove Token').waitFor();
  await button('Save version').click();
  await page.getByText('Version saved.',{exact:true}).waitFor();
  await stable();
  await capture('marketplace-games');
  const project = JSON.parse(await download(button('Download project')));
  assert.equal(project.project.title,'Track line');
  assert.match(project.project.icon,/^data:image\//);
  await page.reload();
  await stable();
  assert.equal(await title.inputValue(),'Track line');
  assert.equal(await button('Runner').getAttribute('aria-pressed'),'true');
  const r = await canvas.boundingBox();
  await canvas.click({position:{x:r.width*.5,y:r.height*.71}});
  await button('Record preview').click();
  await page.getByText('Recording…',{exact:true}).waitFor();
  await canvas.evaluate(()=>new Promise(resolve=>setTimeout(resolve,1100)));
  const [video] = await Promise.all([page.waitForEvent('download'),button('Stop recording').click()]);
  assert.ok((await readFile(await video.path())).byteLength>100);
  await goto('#/supercomputer/marketplace/apps');
  await button('Study cards').click();
  await page.getByLabel('One question | answer per line').fill('Blue | Azul\nGreen | Verde');
  await stable();
  await capture('marketplace-apps');
  await button('Share…').click();
  const link = page.getByLabel('Play link');
  const uneditable = await link.inputValue();
  await page.getByLabel('Include an option to edit a copy').check();
  const editable = await link.inputValue();
  await goto(new URL(uneditable).hash);
  await canvas.waitFor();
  assert.equal(await button('Edit a copy').count(),0);
  await goto(new URL(editable).hash);
  await button('Edit a copy').click();
  await page.getByLabel('One question | answer per line').waitFor();
  assert.equal(await page.getByLabel('One question | answer per line').inputValue(),'Blue | Azul\nGreen | Verde');
  await write('playable-checks',{template:project.project.template,shared:true,recording:video.suggestedFilename()});
});
