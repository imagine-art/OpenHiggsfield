// Exercise the guide-based task gallery and handoff after production assets are built.
import assert from 'node:assert/strict';
import {checkBrowser} from './check-browser.mjs';

await checkBrowser(async ({page, width, capture, write, goto, route, button, link}) => {
  await goto('#/supercomputer/marketplace/skills');
  await page.getByRole('heading', {name:'Skills',exact:true}).waitFor();
  assert.equal(await link('Apps').getAttribute('href'), '#/supercomputer/marketplace/apps');
  assert.equal(await link('Games').getAttribute('href'), '#/supercomputer/marketplace/games');
  await capture('agent-skills');
  const boxes = await page.locator('.agent-skill-grid article').evaluateAll(cards => cards.map(card => {
    const {x,y,width,height} = card.getBoundingClientRect();
    return {x,y,width,height};
  }));
  assert.ok(boxes.length >= 2);
  assert.ok(boxes.every(card => card.x >= 0 && card.x + card.width <= width));
  assert.equal(boxes[0].y === boxes[1].y, width === 1440);
  await write('agent-skills',{width,boxes});
  await button('New skill').click();
  await page.getByLabel('Skill name').fill('Railway study');
  await page.getByLabel('Instructions',{exact:true}).fill('Build a scene in {{Place}}.');
  await button('Save skill').click();
  await page.getByRole('heading',{name:'Railway study'}).waitFor();
  await page.reload();
  await page.getByRole('searchbox',{name:'Search skills'}).fill('Railway study');
  await button('Use skill').click();
  await page.getByLabel('Place',{exact:true}).fill('a greenhouse');
  await button('Review in Agent').click();
  await route('#/agent');
  assert.equal(await page.getByLabel('Prompt',{exact:true}).inputValue(),'Build a scene in a greenhouse.');
  await link('Skills').click();
  await page.getByRole('searchbox',{name:'Search skills'}).fill('Scene to shot list');
  await button('Use skill').click();
  await page.getByLabel('Scene',{exact:true}).fill('A bell rings. The night train leaves.');
  await button('Review in Agent').click();
  await route('#/agent');
  await button('Add to queue').click();
  await button('Allow once').click();
  await link('Open Scene to shot list').waitFor();
  await page.reload();
  await link('Open Scene to shot list').waitFor();
  await capture('agent-skill-result');
  await link('Open Scene to shot list').click();
  await page.waitForFunction(() => location.hash.startsWith('#/cinema/'));
});
