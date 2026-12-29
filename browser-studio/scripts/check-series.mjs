import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser,root } from './check-browser.mjs';
import { bounded,delta,downloadButton,frame,verifyMovie } from './editor-output.mjs';

const story = `Title: Saturn Return

# The signal

EXT. LOWER ORBIT - DAWN

Saturn emerges over the station.

RAE
Can you see it?

INT. RADIO ROOM - NIGHT

An instrument pulses with color.

LIN
Almost. Turn up the gain.

# Transmission

INT. CABIN - NIGHT

The carrier wave grows stronger.

RAE (V.O.)
I hear a voice.`;
const sha = bytes=>createHash('sha256').update(bytes).digest('hex');
async function review(context, stage) {
  const {page,button,goto,capture,write,width,mobile,link}=context;
  const tab=name=>page.getByRole('tab',{name,exact:true});
  const box=name=>page.getByRole('textbox',{name,exact:true});
  const select=name=>page.getByRole('combobox',{name,exact:true});
  const scene=n=>button('Scene '+n);
  const take=()=>downloadButton(page,button('Download take'));
  const stop=button('Stop');
  const idle=()=>stop.waitFor({state:'hidden',timeout:100000});
  await goto('#/anime-studio');
  await link('Import script or edit episodes').click();
  await page.waitForURL('**/#/original-series');
  await tab('Script').click();
  await box('Source script').fill('');
  await button('Import episodes').click();
  assert.match(await page.getByRole('alert').innerText(),/Enter a script/);
  await page.locator('.series input[type=file]').setInputFiles({name:'return.fountain',mimeType:'text/plain',buffer:Buffer.from(story)});
  await page.waitForFunction(()=>document.querySelector('.series textarea')?.value.includes('Saturn Return'));
  page.once('dialog',dialog=>dialog.accept());
  await button('Import episodes').click();
  assert.equal(await box('Series name').inputValue(),'Saturn Return');
  assert.equal(await box('Dialogue 1').inputValue(),'Can you see it?');
  await select('Location').selectOption('planet');
  await button('Later').click();
  assert.equal(await select('Episode').inputValue(),'1');
  await button('Earlier').click();
  await box('Episode title').fill('Contact');
  await button('Move down').click();
  assert.equal(await scene(2).getAttribute('aria-pressed'),'true');
  await button('Move up').click();
  await tab('Cast').click();
  assert.equal(await box('Cast name').count(),2);
  await button('Portrait for RAE').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/character-sheet.jpg'));
  await page.getByAltText('RAE reference').waitFor();
  await box('Continuity notes').first().fill('Station operator');
  await box('Cast name').first().fill('RAE L.');
  await capture('cast');
  await select('Episode').selectOption('1');
  assert.equal(await select('Speaker 1').locator('option:checked').textContent(),'RAE L.');
  await select('Episode').selectOption('0');
  await scene(2).click();
  await select('Location').selectOption('silk');
  await box('Dialogue 1').fill('');
  stage('cancel initial renders');
  await button('Render pending').click();
  await stop.click();
  await idle();
  assert.match(await scene(1).innerText(),/Waiting/);
  stage('render and recover a missing line');
  await button('Render pending').click();
  await button('Retry scene').waitFor({timeout:100000});
  assert.match(await scene(1).innerText(),/Ready/);
  assert.match(await scene(2).innerText(),/Failed/);
  assert.match(await page.getByRole('alert').innerText(),/missing dialogue/);
  assert(await button('Export episode').isDisabled());
  await capture('retry');
  await scene(1).click();
  stage('download and reload the first take');
  const first = await take();
  await page.reload();
  await button('Download take').waitFor();
  assert(first.equals(await take()));
  await tab('Cast').click();
  await page.getByAltText('RAE L. reference').waitFor();
  assert.equal(await box('Continuity notes').first().inputValue(),'Station operator');
  await scene(2).click();
  await box('Dialogue 1').fill('Almost. Listen closely.');
  stage('retry the second scene');
  await button('Retry scene').click();
  await idle();
  assert.match(await scene(2).innerText(),/Ready/);
  const second = await take();
  assert(!second.equals(first));
  await scene(1).click();
  assert(first.equals(await take()));
  assert.equal(await button('Take 2').count(),0);
  assert(await button('Export episode').isEnabled());
  stage('play, rewind and inspect the first take');
  await button('Play take').click();
  await page.waitForFunction(()=>document.querySelector('.series-player video')?.currentTime>.2);
  await button('Pause take').click();
  await page.waitForFunction(()=>+document.querySelector('[aria-label="Take position"]').value>.1);
  await page.getByRole('slider',{name:'Take position'}).press('Home');
  await page.waitForFunction(()=>{
    const video = document.querySelector('.series-player video');
    return video?.currentTime === 0 && !video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
  });
  assert.equal(await page.locator('.series-player video').evaluate(el=>el.currentTime),0);
  await page.locator('.series-player video').evaluate(frame,.7);
  if (mobile) await page.locator('.series-player').evaluate(el=>el.scrollIntoView({block:'center'}));
  await capture('ready');
  stage('export the episode');
  const bytes=await downloadButton(page,button('Export episode'),120000);
  stage('verify the Library copy and inspect the cut');
  const {info,video}=await verifyMovie(context,bytes,'Saturn Return · Contact',6,false,2);
  const start=await video.evaluate(frame,.1),middle=await video.evaluate(frame,2.8),end=await video.evaluate(frame,4.6);
  assert(delta(start,middle)>.12);
  assert(delta(middle,end)>3);
  await capture('episode');
  stage('reopen the timeline');
  await link('Reopen edit').click();
  await page.locator('.track-picture .clip').first().waitFor();
  assert.equal(await page.locator('.track-picture .clip').count(),2);
  stage('select two portrait takes');
  await goto('#/short-drama');
  await link('Import script or edit episodes').click();
  await page.waitForURL('**/#/studios/series/drama');
  await tab('Style').click();
  assert.equal(await tab('9:16').getAttribute('aria-selected'),'true');
  await tab('Still').click();
  await tab('Scene').click();
  await select('Location').selectOption('planet');
  await button('Render scene').click();
  await button('Download take').waitFor({timeout:30000});
  const png=await take();
  const portrait=[png.readUInt32BE(16),png.readUInt32BE(20)];
  assert.deepEqual(portrait,[480,854]);
  await button('New take').click();
  await button('Take 2').waitFor();
  await button('Take 1').click();
  assert(png.equals(await take()));
  await box('Dialogue 1').fill('Another take.');
  assert.match(await scene(1).innerText(),/Changed/);
  await button('Take 1').click();
  assert(png.equals(await take()));
  await capture('previous');
  const result={...info,episodeOrderPreserved:true,sharedCast:true,cancelled:true,retriedOnlySecond:true,
    firstTake:sha(first),secondTake:sha(second),motionDelta:delta(start,middle),cutDelta:delta(middle,end),portrait};
  await write('episode',result);
  if(width===1440&&process.env.STUDIO_SCREEN_DIR)await writeFile(join(process.env.STUDIO_SCREEN_DIR,'contact.mp4'),bytes);
  console.log(width,result);
}
let current = 'start local browser';
try {
  await checkBrowser(async context => {
    const stage = task => { current = context.width + 'px, ' + task; };
    stage('import screenplay and configure cast');
    await bounded(review(context, stage), 300000, 'Series replay at ' + context.width + 'px');
  });
} catch (error) {
  console.error(error);
  console.error('Series check failed during ' + current + ' — ' + String(error.message).split('\n')[0]);
  process.exitCode = 1;
}
