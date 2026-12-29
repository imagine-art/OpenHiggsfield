// Decode both files, including newly painted borders, and verify the original
// content stays visible in the center. No model or service needed for texture.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';
await checkBrowser(async ({page,goto,button,capture}) => {
  await goto('#/reframe');
  for (const video of [false,true]) {
    const name = video?'video':'image';
    await button('Choose '+name).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/after-hours.'+(video?'mp4':'jpg')));
    await page.getByRole('tab',{name:'Fit',exact:true}).click();
    await button('Generate edges').click();
    const output = page.locator('.reframe-result');
    await output.waitFor({timeout:180000});
    const stats = await output.evaluate(async el => {
      if (el instanceof HTMLVideoElement) {
        if (el.readyState < 2) await new Promise(resolve => el.onloadeddata=resolve);
      } else await el.decode();
      const ctx = new OffscreenCanvas(54,96).getContext('2d');
      ctx.drawImage(el,0,0,54,96);
      return [4,40,75].map(y => {
        const data = ctx.getImageData(0,y,54,16).data;
        const tones = Array.from(data).filter((_,i)=>i%4!==3);
        return Math.max(...tones)-Math.min(...tones);
      });
    });
    assert.ok(stats.every(delta=>delta>10),JSON.stringify(stats));
    const download = button('Download extended '+(video?'MP4':'PNG'));
    const result = await downloadButton(page,download);
    assert.equal(video?result.toString('ascii',4,8):result.toString('ascii',1,4),video?'ftyp':'PNG');
    await capture('extended-'+name);
    await button('Undo').click();
    await output.waitFor({state:'hidden'});
    await button('Redo').click();
    assert.ok(result.equals(await downloadButton(page,download)));
  }
},[1440,390]);
