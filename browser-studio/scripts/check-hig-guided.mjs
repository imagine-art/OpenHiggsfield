// Deferred browser checks. Use only the studio's original stills, a local speech
// recording and a same-origin HTML fixture. Neither models nor keys are needed.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {checkBrowser,root} from './check-browser.mjs';
import {delta,downloadButton,frame,verifyMovie} from './editor-output.mjs';

const title='Last train at dawn';
const photos=['after-hours.jpg','amber-dunes.jpg'];
const audio=join(root,'docs/local-runs/speech.wav');

await checkBrowser(async context=>{
  const {page,goto,capture,base,button,link,width}=context;
  const field=name=>page.getByLabel(name,{exact:true});
  const click=async name=>button(name).click();
  const saved=()=>page.locator('.guided-tools').getByRole('status').filter({hasText:/^Saved$/}).waitFor();
  const choose=async(label,path)=>{
    await click(label);
    const dialog=page.getByRole('dialog');
    await dialog.locator('input[type=file]').setInputFiles(path);
    await dialog.waitFor({state:'hidden'});
  };

  for(const [slug,fieldName,count] of [
    ['commercial','Product',5],['content-factory','Topic',8],['faceless-studio','Tell me about',5]
  ]) {
    await goto('#/'+slug);
    await field(fieldName).fill(title);
    await capture('guided-'+slug);
    await click('Edit as a movie');
    await saved();
    assert.equal(await field('Movie name').inputValue(),title);
    assert.equal(await page.locator('.guided-strip button').count(),count);
    await click('Scene 2');
    await field('Scene caption').fill('Before sunrise');
    await saved();
    await page.reload();
    await saved();
    assert.equal(await field('Scene caption').inputValue(),'Before sunrise');
    await capture('guided-'+slug+'-movie');
    if(slug==='content-factory') {
      await click('Start episode from this scene');
      await page.getByText('Scene 1 of 1',{exact:true}).waitFor();
      assert.equal(await field('Series or campaign').inputValue(),title);
    }
  }

  await page.route(base+'product.html',route=>route.fulfill({contentType:'text/html',body:
    '<title>Marked mug</title><meta name="description" content="Stoneware"><script>throw Error("untrusted")</script>'}));
  await goto('#/url-to-video');
  await field('Product page').fill(base+'product.html');
  await click('Read page');
  await page.waitForFunction(()=>document.querySelector('input[value="Marked mug"]'));
  assert.equal(await field('Opening message').inputValue(),'Stoneware');
  await field('Opening message').fill('Thrown on a wheel');
  await field('End card').fill('Visit our studio');
  await click('Use these three scenes');
  await click('Scene 3');
  assert.equal(await field('Scene caption').inputValue(),'Visit our studio');
  await field('Product page').fill('data:text/html,bad');
  await click('Read page');
  await page.getByRole('alert').filter({hasText:'web address'}).waitFor();
  assert.equal(await field('Opening message').inputValue(),'Thrown on a wheel');
  await capture('guided-url-to-video');

  await goto('#/musical-cards');
  await field('Recipient').fill('Mira');
  await field('Occasion').fill('A new home');
  await field('Personal note').fill('The view is worth the stairs');
  await click('Update card');
  await click('Scene 2');
  assert.equal(await field('Scene caption').inputValue(),'For Mira');
  await choose('Choose soundtrack',audio);
  await click('Fit to soundtrack');
  await saved();
  await page.reload();
  await saved();
  assert.equal(await field('Recipient').inputValue(),'Mira');
  await page.locator('.guided-block audio').waitFor();
  await capture('guided-musical-cards');
  await click('Preview movie');
  await page.getByRole('dialog').locator('canvas').waitFor();
  await click('Keep editing');
  await click('Open in Editing Room');
  await page.locator('.track-picture .clip').nth(2).waitFor();
  assert.equal(await page.locator('.clip-audio').count(),1);

  await goto('#/shorts-studio');
  await field('About what?').fill(title);
  await capture('guided-shorts-studio');
  await click('Edit as a movie');
  await saved();
  const captions='1\n00:00:00,000 --> 00:00:02,000\nEnd of the line\n\n2\n00:00:02,000 --> 00:00:04,000\nWaiting for sunrise\n';
  await page.locator('.guided-file input').setInputFiles({name:'station.srt',mimeType:'application/x-subrip',buffer:Buffer.from(captions)});
  await click('Replace scenes from script');
  await page.getByText('Scene 1 of 2',{exact:true}).waitFor();
  for (const [i,file] of photos.entries()) {
    await click('Scene '+(i+1));
    await choose('Choose picture',join(root,'apps/web/public/reel',file));
    await page.getByAltText(file,{exact:true}).waitFor();
  }
  await choose('Choose narration',audio);
  await page.locator('.guided-block audio').waitFor();
  await field('Scene caption').fill('Morning on the platform');
  await click('Undo');
  assert.equal(await field('Scene caption').inputValue(),'Waiting for sunrise');
  await click('Redo');
  assert.equal(await field('Scene caption').inputValue(),'Morning on the platform');
  await click('Caption style: Boxed captions');
  await page.getByRole('menuitemradio',{name:'Yellow',exact:true}).click();
  await click('Save and close');
  await page.getByRole('link',{name:new RegExp(title)}).click();
  await saved();
  await page.reload();
  await saved();
  assert.equal(await field('Scene caption').inputValue(),'Morning on the platform');
  assert.equal(await field('Scene length in seconds').inputValue(),'2');
  await page.getByAltText(photos[1]).waitFor();
  await button('Caption style: Yellow').waitFor();
  await capture('guided-shorts-movie');
  await click('Preview movie');
  await click('Play movie');
  await page.waitForFunction(()=>Number(document.querySelector('.guided-review input')?.value)>.05);
  await click('Pause movie');
  await click('Keep editing');
  const bytes=await downloadButton(page,button('Export movie'),90000);
  await link('Reopen exported timeline').waitFor();
  const {video}=await verifyMovie(context,bytes,title,4,true,0,'9:16');
  const a=await video.evaluate(frame,.5), b=await video.evaluate(frame,2.5);
  assert(delta(a,b)>4,'Expected different source pictures');
  assert(a.yellow>5 && b.yellow>5,'Missing caption colour');
  await page.getByRole('link',{name:'Reopen edit',exact:true}).click();
  await page.locator('.track-picture .clip').nth(1).waitFor();
  const srt=await downloadButton(page,button('Export SRT'));
  assert.match(srt.toString(),/00:00:02,000 --> 00:00:04,000\nMorning on the platform/);
  console.log('Guided studios, saved variants and decoded Shorts export passed',width);
});
