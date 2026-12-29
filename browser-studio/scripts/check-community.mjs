// Browser check for the final verification window. Uses bundled stories, never external identity or media.
import assert from 'node:assert/strict';
import {checkBrowser} from './check-browser.mjs';

await checkBrowser(async ({page, width, button, link, goto, capture, write, route}) => {
  const layout = {};
  async function inspect(name, selector) {
    const target = page.locator(selector).first();
    await target.waitFor();
    await capture(name);
    const bounds = await target.boundingBox();
    assert.ok(bounds && bounds.width > 0 && bounds.x >= -1 && bounds.x + bounds.width <= width + 1);
    layout[name] = bounds;
    assert.equal(await page.locator('a[href="#/community/originals"]').count(), 0);
  }

  await goto('#/community');
  await inspect('community', '.show-feature');
  // Public geometry from docs/public-screen-inventory.md and the saved phone measurements.
  const frame = await page.locator('.showcase').boundingBox();
  assert.ok(Math.abs(frame.y - (width === 390 ? 100 : 68)) <= 2);
  if (width === 1440) {
    assert.ok(Math.abs(frame.width - 1376) <= 2);
    assert.ok(Math.abs(frame.height - 653) <= 4);
  }
  assert.equal(await link('Contests').getAttribute('href'), '#/community/contests');
  await button('Watch & Explore').click();
  await page.waitForFunction(() => document.querySelector('dialog video')?.currentTime > 0);
  await link('View project by Studio Library').click();
  await route('#/@studio-library/projects/after-the-storm');
  await inspect('creator-project', '.com-detail');
  await button('Save film').click();
  await page.reload();
  await button('Remove saved film').waitFor();
  await link('Example by Studio Library').click();
  await route('#/@studio-library');
  await inspect('creator-profile', '.com-creator');
  assert.equal(await page.locator('.com-strip-cards a').count(), 4);
  await link('Saved').click();
  await page.getByRole('heading',{name:'After the Storm'}).waitFor();
  await button('Remove saved film').click();
  await page.getByText('No matching films').waitFor();

  await link('Creators').click();
  await inspect('community-creators', '.com-creator');
  const profile = await page.locator('.com-person').first().boundingBox();
  const strip = await page.locator('.com-strip-cards').first().boundingBox();
  if (width === 390) assert.ok(strip.y >= profile.y + profile.height);
  else {
    assert.equal(Math.round(profile.width),416);
    assert.ok(strip.x >= profile.x + profile.width);
  }
  assert.equal(Math.round((await page.locator('.com-avatar').first().boundingBox()).width), width === 390 ? 56 : 88);
  await page.getByRole('searchbox',{name:'Search community'}).fill('Low Tide');
  assert.equal(await page.locator('.com-strip-cards a').count(), 1);
  await page.getByRole('searchbox',{name:'Search community'}).fill('');
  await link('Shots').click();
  await inspect('community-generations', '.com-idea');
  assert.equal(await page.locator('.com-idea').count(), 12);
  await page.getByRole('link',{name:'Create video'}).first().click();
  await page.waitForFunction(() => location.hash.startsWith('#/ai/video?'));
  const params = new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
  assert.ok(params.get('prompt').includes('dunes'));
  assert.equal(params.get('duration'), '3');
  await goto('#/community/projects');
  await inspect('community-projects', '.com-share');
  await page.locator('.com-strip-cards a').first().click();
  await route('#/community/projects/after-the-storm');
  await inspect('community-project', '.com-detail');
  await button('Remix in Cinema Studio').click();
  await page.waitForFunction(() => location.hash.startsWith('#/cinema/project_'));
  await page.getByLabel('Film title').waitFor();
  await goto('#/community/projects');
  await page.getByText('From After the Storm · Studio Library').waitFor();
  await page.getByLabel('Credit on remix link').fill('Jo');
  await button('Create remix link').click();
  const snapshot = new URL(await page.getByLabel('Remix link').inputValue());
  await goto(snapshot.hash);
  await page.getByText('Credit supplied with this link · After the Storm · Studio Library · Jo').waitFor();
  await write('community-layout', {width, layout});
});
