// End-of-cycle check against the built helper with the local voice tools set up.
// Supply an explicitly authorized 2–30 second voice recording. No paid requests.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const {VOICE_TEST_RECORDING:file, VOICE_TEST_CONSENT:consent, PORT='4747'}=process.env;
if(!file||consent!=='yes')throw Error('Provide VOICE_TEST_RECORDING and set VOICE_TEST_CONSENT=yes only with permission to clone the voice.');
const base='http://127.0.0.1:'+PORT;
const browser=await chromium.launch({channel:process.env.SCREEN_BROWSER||'chrome'});
try {
  const page=await browser.newPage();
  await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const button=name=>page.getByRole('button',{name,exact:true});
  const tool=page.getByLabel('Voice tool',{exact:true});
  const result=page.locator('.voice-desk .talk-time audio');
  const check=async(name,count=1)=>{
    await button(name).click();
    await result.first().or(page.locator('.voice-desk [role=alert]')).first().waitFor({timeout:21*60_000});
    assert.equal(await result.count(),count,await page.locator('.voice-desk').innerText());
    const seconds=await result.first().evaluate(async audio=>{
      const data=await (await fetch(audio.src)).arrayBuffer();
      const decoded=await new OfflineAudioContext(1,1,48000).decodeAudioData(data);
      if(!decoded.getChannelData(0).some(s=>Math.abs(s)>.005))throw Error('Voice track is silent.');
      return decoded.duration;
    });
    assert(seconds>.1);
    return seconds;
  };
  await page.goto(base+'/#/audio/qwen');
  await button('Choose a recording').click();
  await page.locator('input[type=file]').last().setInputFiles(file);
  await page.getByLabel('Words to speak').fill('A calm morning on the bay.');
  const permission=page.getByRole('checkbox',{name:/explicit permission/});
  await permission.check();
  await button('Save draft').click();
  await page.getByText('Draft saved on this device.').waitFor();
  await page.reload();
  await page.getByText('Opened the saved draft.').waitFor();
  assert(!await permission.isChecked());
  assert(await button('Make speech').isDisabled());
  await permission.check();
  await check('Make speech');
  await tool.selectOption('design');
  await check('Make speech');
  await tool.selectOption('clean');
  const seconds=await check('Separate tracks',2);
  await tool.selectOption('split');
  await page.getByLabel('Cut at (s)').fill('1');
  assert(Math.abs(await check('Save both parts',2)-1)<.001);
  await tool.selectOption('replace');
  await button('Replacement audio').click();
  await page.locator('input[type=file]').last().setInputFiles(file);
  assert(Math.abs(await check('Save edited audio')-seconds-1)<.001);
} finally { await browser.close(); }
