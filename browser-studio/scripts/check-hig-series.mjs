import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton, verifyMovie } from './editor-output.mjs';

// Deferred to the browser pass. The older check-series also covers rendering and retry across two episodes.
await checkBrowser(async context=>{
  const {page,button,goto,capture,link}=context;
  const box=name=>page.getByRole('textbox',{name,exact:true});
  const saved=()=>page.getByText('Saved in this browser',{exact:true}).waitFor();
  const upload=async (name,file)=>{
    await button(name).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,file));
  };
  for (const route of ['anime-studio','short-drama']) {
    await goto('#/'+route);
    await button('New project').click();
    const title=route+' ferry';
    await box('Series name').fill(title);
    await button('Add scene').click();
    await box('Action').fill('A paper ferry reaches the coast.');
    await saved();
    await goto('#/'+route);
    await page.getByRole('searchbox',{name:'Search projects'}).fill('ferry');
    const open=page.getByRole('button',{name:new RegExp('Open project.*'+title)});
    await open.waitFor();
    await capture(route+'-library');
    await open.click();
    assert.equal(await button('Scene 2').getAttribute('aria-pressed'),'true');
    assert.equal(await box('Action').inputValue(),'A paper ferry reaches the coast.');
    await button('Undo').click();
    assert.equal(await box('Action').inputValue(),'');
    await button('Redo').click();
    await saved();
  }
  await goto('#/original-series');
  await page.locator('summary').filter({hasText:'Browse original stories'}).click();
  await page.getByRole('searchbox',{name:'Search stories'}).fill('letter');
  assert.equal(await page.locator('.series-originals article').count(),1);
  assert.equal(await link('Browse example films ↗').getAttribute('href'),'#/community/examples');
  await capture('original-series-stories');
  await saved();
  await button('Use Low Tide').click();
  assert.equal(await box('Series name').inputValue(),'Low Tide');
  await saved();
  await goto('#/script-to-video');
  const script='Title: Paper Lantern\n\n# Crossing\n\nEXT. SEA - DAWN\n\nA lantern lifts into the breeze.';
  await box('Source script').fill(script);
  await saved();
  await page.reload();
  assert.equal(await box('Source script').inputValue(),script);
  assert.equal((await downloadButton(page,button('Download script'))).toString(),script);
  await capture('script-to-video-import');
  page.once('dialog',dialog=>dialog.accept());
  await button('Import episodes').click();
  await upload('Background picture','apps/web/public/reel/amber-dunes.jpg');
  await upload('Choose prop','apps/web/public/example-cutout.png');
  await upload('Scene recording','docs/local-runs/speech.wav');
  await page.getByRole('slider',{name:'Prop size'}).press('ArrowRight');
  await button('Render scene').click();
  await button('Download take').waitFor({timeout:90000});
  await saved();
  await page.reload();
  await button('Download take').waitFor();
  assert.equal(await page.getByRole('slider',{name:'Prop size'}).inputValue(),'37');
  await capture('script-to-video-ready');
  const bytes=await downloadButton(page,button('Export episode'),120000);
  await verifyMovie(context,bytes,'Paper Lantern · Crossing',3,true,1);
});
