// Verify local artwork, previews, navigation and setup without using a provider.
import assert from 'node:assert/strict';
import { checkBrowser } from './check-browser.mjs';

async function checkCardMedia(page, clips) {
  const workflow = page.locator('.launch-card');
  const cards = await workflow.evaluateAll(items => items.map(item => [
    item.querySelector('strong').innerText, item.hash,
    [...item.querySelectorAll('img,video')].map(m => new URL(m.src).pathname.split('/').pop()),
  ]));
  assert.deepEqual(cards.slice(0, 7), [
    ['Make a film with two pictures', '#/home?start=film', ['after-hours.avif','amber-dunes.avif']],
    ['Track a moving subject', '#/motion?move=tracking', ['night-crossing.mp4']],
    ['Animate a portrait', '#/apps/animate', ['animate.avif']],
    ['Direct a film in Cinema Studio', '#/cinema', ['ember-tide.mp4']],
    ['Bring your product to life', '#/studios/ads', ['studio-arc.mp4']],
    ['Storyboard Generator', '#/storyboard', ['storyboard-sheet.avif']],
    ['Edit part of an image', '#/image-editing', ['colourise.avif']],
  ]);
  assert.equal(await workflow.locator('.motion-type').count(), 1);

  const ideas = page.getByRole('region', {name:'video ideas'}).locator('a');
  const sources = await ideas.evaluateAll(items => items.map(a => a.querySelector('video').src));
  assert.deepEqual(sources.sort(), [...clips].sort());
  for (const item of await ideas.all()) {
    const prompt = new URLSearchParams((await item.getAttribute('href')).split('?')[1]).get('prompt');
    assert.equal(prompt, await item.locator('span').innerText());
  }
  const mismatch = await page.locator('main video[poster]').evaluateAll(items =>
    items.filter(v => new URL(v.src).pathname.replace(/\.mp4$/, '.avif') !== new URL(v.poster).pathname).map(v => v.src));
  assert.deepEqual(mismatch, [], 'each poster must match its clip');

  await page.locator('main img').evaluateAll(items => Promise.all(items.map(img => { img.loading='eager'; return img.decode(); })));
  for (const [query, folder] of [['use','effects'], ['style','styles']]) {
    const presets = page.locator('.home a.card[href*="?'+query+'="]');
    assert.equal(await presets.count(), 16);
    for (const card of await presets.all()) {
      const id = new URLSearchParams((await card.getAttribute('href')).split('?')[1]).get(query);
      const img = card.locator('img');
      assert.equal(await img.getAttribute('src'), './reel/'+folder+'/'+id+'.avif');
      assert.ok(await img.evaluate(el => el.naturalWidth >= 768 && el.naturalHeight >= 960), id + ' needs a portrait cover');
    }
  }
  await workflow.filter({hasText:'Animate a portrait'}).click();
  await page.locator('main .app-page[data-tool=animate][data-output=video]').waitFor();
}

await checkBrowser(async ({page, width, mobile, goto, button, capture}) => {
  await goto('#/home');
  assert.equal(await page.locator('.spotlight video').count(), 0, 'no floating player on the hero');
  const tools = page.locator('.tool-cover');
  await page.locator('.spotlight-art img').evaluate(img => img.decode());
  assert.deepEqual(await page.locator('.spotlight-art img').evaluate(img => [img.naturalWidth, img.naturalHeight]), [3136,1344]);
  assert.match(await page.locator('.spotlight-kicker').textContent(), /Free & open source/);
  assert.equal(await page.locator('.spotlight-actions a').getAttribute('href'), '#/cinema');
  assert.deepEqual(await tools.filter({has: page.locator('.tool-free')}).evaluateAll(a=>a.map(link=>link.hash)),
    ['#/image-editing','#/editing-room']);
  assert.deepEqual(await tools.evaluateAll(links => links.map(a=>a.hash)),
    ['#/ai/image','#/ai/video','#/image-editing','#/editing-room','#/audio','#/effects']);
  await tools.locator('img').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
  assert.deepEqual(await tools.evaluateAll(links => links.map(a => {
    const media = a.querySelector('img,video');
    return [a.querySelector('strong').innerText, new URL(media.src).pathname.split('/').pop()];
  })), [
    ['Create image', 'create-image.avif'], ['Create video', 'violet-gate.mp4'],
    ['Edit image', 'edit-image.avif'], ['Edit video', 'editing-room.avif'],
    ['Create audio', 'create-audio.avif'], ['Effects', 'effects.avif'],
  ]);
  assert.ok(await tools.locator('.tool-art img').evaluateAll(imgs =>
    imgs.length === 4 && imgs.every(img => img.naturalWidth >= 960 && img.naturalHeight >= 960)));
  await button('Watch reel').click();
  const thumbs = page.locator('.shot-thumb');
  const player = page.locator('.studio-reel video');
  await player.waitFor();
  assert.equal(await thumbs.count(), 6);
  const clips = [];
  for (let i = 0; i < 6; i++) {
    await thumbs.nth(i).click();
    await page.waitForFunction(() => {
      const v = document.querySelector('.studio-reel video');
      return v?.videoWidth === 1280 && v.videoHeight === 720 && !v.paused && v.currentTime > 0;
    });
    assert.equal(await thumbs.nth(i).getAttribute('aria-pressed'), 'true');
    const src = new URL(await player.evaluate(v => v.currentSrc));
    assert.match(src.search, /^\?v=[0-9a-f]{12}$/);
    clips.push(src.href);
  }
  assert.equal(new Set(clips).size, 6);
  await thumbs.last().press('ArrowRight');
  await page.locator('.shot-thumb:first-child[aria-pressed=true]:focus').waitFor();
  for (const src of clips) {
    await page.waitForFunction(expected => {
      const v = document.querySelector('.studio-reel video');
      return v?.currentSrc === expected && v.currentTime > 0 && !v.paused;
    }, src);
    await player.evaluate(v => { v.currentTime = v.duration - .18; });
  }
  await page.waitForFunction(() => document.querySelector('.studio-reel video').ended);
  await button('Next clip').click();
  await page.waitForFunction(url => document.querySelector('.studio-reel video').currentSrc === url, clips[0]);
  await button('Previous clip').click();
  await page.waitForFunction(url => document.querySelector('.studio-reel video').currentSrc === url, clips[5]);
  if (mobile) {
    const touch = await page.context().newCDPSession(page);
    const y = Math.round((await player.boundingBox()).y + 45);
    for (const x of [300,245,190,135,80]) {
      await touch.send('Input.dispatchTouchEvent', {type:x===300 ? 'touchStart' : 'touchMove',touchPoints:[{x,y}]});
    }
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.detach();
    await page.waitForFunction(url => document.querySelector('.studio-reel video').currentSrc === url, clips[0]);
  }
  await capture('studio-reel');
  await page.keyboard.press('Escape');
  await player.waitFor({state:'detached'});
  assert.equal(await page.locator('.studio-reel').count(), 0);
  await button('Get started').click();
  await button('Use API').waitFor();
  await button('Run on your own GPU').waitFor();
  await page.keyboard.press('Escape');
  await checkCardMedia(page, clips);
  console.log(width, 'Card media, six clips, player, keyboard, slide selection, setup and tool links passed.');
});
