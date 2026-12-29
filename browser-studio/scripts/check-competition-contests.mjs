// Exercise real local submissions, one-device ballot delivery, and the signed-out
// routes. Run against the production build at 1440 and 390 during final checks.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';

await checkBrowser(async ({page,goto,route,button,link,capture}) => {
  await goto('#/community/contests');
  await page.getByRole('heading',{name:'Join a community'}).waitFor();
  await capture('community-contests');
  await link('Try an example brief ↗').click();
  await route('#/contests/arena-zero');
  await page.getByRole('heading',{name:'Last train'}).waitFor();
  await capture('contest-brief');
  await page.getByRole('tab',{name:'Rules'}).click();
  await page.getByRole('heading',{name:'Suggested rules'}).waitFor();
  await capture('contest-rules');
  await page.getByRole('tab',{name:'Entries'}).click();
  await link('Find a contest').waitFor();
  await link('Host this challenge').click();
  await route('#/contests?example=last-train');
  assert.match(await page.getByLabel('Creative brief').inputValue(),/railway platform/);
  const deadline = days => new Date(Date.now()+86400000*days).toISOString().slice(0,16);
  await page.getByLabel('Entries close').fill(deadline(2));
  await page.getByLabel('Voting closes').fill(deadline(3));
  await button('Create contest').click();
  await page.getByLabel('Creator name').fill('River Studio');
  await page.getByLabel('Submit one picture or video').setInputFiles(join(root,'apps/web/public/reel/after-hours.jpg'));
  await page.waitForFunction(() => document.querySelector('.contest-entry img')?.naturalWidth > 0);
  const download = page.waitForEvent('download');
  await button('Download judge codes').click();
  assert.equal((await download).suggestedFilename(), 'ballot-codes.txt');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.contest-entry img')?.naturalWidth > 0);
  assert.doesNotMatch(await page.locator('.contest-entry').innerText(), /River Studio/);
  await capture('contest-private');
  await link('Grants').first().click();
  await route('#/grants');
  await page.getByRole('heading',{name:'Grants',exact:true}).waitFor();
  await capture('grants');
  await link('Rewards').first().click();
  await route('#/earn');
  await page.getByRole('heading',{name:'Creator rewards'}).waitFor();
  await capture('rewards');
  await link('Connect community').click();
  await route('#/community/cloud');
});
