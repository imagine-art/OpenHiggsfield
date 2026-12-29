// End-of-build test. Use our saved speech and two pictures. No inference, credentials or paid calls.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { delta, downloadButton, frame, number, verifyMovie } from './editor-output.mjs';

await checkBrowser(async context=>{
  const {page,goto,link,button,capture}=context;
  const picker=async (label,path)=>{
    await button(label).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,path));
    await page.getByRole('dialog').waitFor({state:'hidden'});
    await page.locator('.narrated fieldset:enabled').waitFor();
  };
  for(const route of ['shorts-studio','content-factory','faceless-studio','explainer-intro']){
    await goto('#/'+route);
    await link('Edit narrated episodes').click();
    await page.getByRole('heading',{name:'Narrated episodes'}).waitFor();
    if(route==='shorts-studio'){
      await button('Use example').click();
      await button('Plan scenes').click();
      await button('Scene 2').click();
      await button('Save variant').click();
      const text=page.getByLabel('Narration and caption');
      const old=await text.inputValue();
      await text.fill('The ferry crossed the bay.');
      await button('Undo').click();
      assert.equal(await text.inputValue(),old);
      await button('Redo').click();
      await button('Save series').click();
      await page.getByText('Saved in this browser',{exact:true}).waitFor();
      await capture('shorts-variant');
    }
    if(route==='content-factory'){
      assert.equal(await page.getByLabel('Narration and caption').inputValue(),'The ferry crossed the bay.');
      await page.getByLabel('Episode or variant').selectOption('0');
      assert.match(await page.getByLabel('Narration and caption').inputValue(),/last ferry/);
    }
  }
  await page.getByLabel('Episode name').fill('River crossing');
  await picker('Choose narration','docs/local-runs/speech.wav');
  await page.getByLabel('Open document').setInputFiles({
    name:'recording.srt',mimeType:'application/x-subrip',
    buffer:Buffer.from('1\n00:00:00,250 --> 00:00:01,950\nThe last train crossed\n\n2\n00:00:02,000 --> 00:00:04,000\nthe stone bridge just before sunrise.')
  });
  await page.getByText('Review the script, then plan scenes.').waitFor();
  await button('Plan scenes').click();
  await number(page,'Start (s)',.125);
  await picker('Choose scene picture','apps/web/public/reel/after-hours.jpg');
  await button('Scene 2').click();
  await picker('Choose scene picture','apps/web/public/reel/amber-dunes.jpg');
  await page.getByLabel('Caption style').selectOption('yellow');
  await button('Review episode').click();
  await page.getByText('Saved in this browser',{exact:true}).waitFor();
  await page.reload();
  await button('Play episode').waitFor();
  await capture('faceless-review');
  const srt=(await downloadButton(page,button('Download captions'))).toString();
  assert.match(srt,/00:00:00,125 --> 00:00:01,950/);
  const bytes=await downloadButton(page,button('Export video'),90000);
  const {video}=await verifyMovie(context,bytes,'River crossing',4,true,0,'9:16');
  const first=await video.evaluate(frame,.04);
  const caption=await video.evaluate(frame,.65);
  const last=await video.evaluate(frame,2.5);
  assert(caption.yellow>first.yellow+5);
  assert(delta(caption,last)>5);
  const audible=await video.evaluate(async el=>{
    const context=new OfflineAudioContext(1,1,24000);
    const sound=await context.decodeAudioData(await (await fetch(el.src)).arrayBuffer());
    return sound.duration>3.8&&sound.getChannelData(0).some(v=>Math.abs(v)>.01);
  });
  assert(audible);
  await link('Reopen edit').click();
  await page.locator('.track-picture .clip').nth(1).waitFor();
  assert.equal((await downloadButton(page,button('Export SRT'))).toString(),srt);
});
