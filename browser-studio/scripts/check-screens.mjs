// Exercise the production build with its real helper. No keys or model downloads.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { FEATURES, featureById } from '../apps/web/src/features.ts';
import { pluginLinks } from '../apps/web/src/kit/plugin-links.ts';
import { parse } from '../apps/web/src/kit/router.ts';
import { studioDestinations } from '../apps/web/src/kit/studio-destinations.ts';
import { STUDIOS } from '../packages/catalog/src/studios.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = process.env.STUDIO_SCREEN_DIR || join(root, 'screenshots');
const origin = 'http://127.0.0.1:' + (process.env.PORT || 4747);
const screens = [
  '', ...FEATURES.map(f => f.id), ...STUDIOS.map(s => 'studios/' + s.id),
  ...studioDestinations.map(([slug]) => slug), ...pluginLinks.map(p => p.route),
  'ai/image', 'ai/video', 'video/edit', 'video/recreate', 'video/lip-sync', 'video/extend', 'video/steady',
  'audio/dialogue', 'audio/translate', 'audio/voice', 'audio/qwen', 'audio/sound', 'audio/change', 'audio/music',
  'studios/comic', 'studios/series', 'influencer/studio', 'canvas/room', 'editor/new', 'editor?tool=moments',
  'video/side-by-side',
];
const documents = new Map();
const fail = message => {
  console.error(message);
  process.exitCode = 1;
};

// A successful HTTP response for index.html says nothing about a hash route.
// Check the router and open the actual destinations found on each main screen.
async function links(page, queue, from, selector = 'a[href]') {
  const targets = await page.locator(selector).evaluateAll(nodes => nodes.map(a => a.getAttribute('href')));
  for (const href of new Set(targets)) {
    if (!href?.trim() || href === '#') {
      fail(`${from} has an empty link`);
      continue;
    }
    const url = new URL(href, page.url());
    if (['mailto:', 'tel:', 'blob:', 'data:'].includes(url.protocol)) continue;
    if (!['http:', 'https:'].includes(url.protocol)) {
      fail(`${from} has an invalid link ${href}`);
    } else if (url.origin !== origin || !['/', '/index.html'].includes(url.pathname)) {
      if (!documents.has(url.href)) documents.set(url.href, from);
    } else if (url.hash && !url.hash.startsWith('#/')) {
      if (!await page.evaluate(id => !!document.getElementById(id), decodeURIComponent(url.hash.slice(1))))
        fail(`${from} has a missing target ${href}`);
    } else {
      const route = url.hash.slice(2);
      const id = parse(route).path[0] || 'home';
      if (!featureById(id)) fail(`${from} links to an unknown screen ${href}`);
      else if (!queue.has(route)) queue.set(route, from);
    }
  }
}

async function navigation(page, queue, mobile) {
  await page.getByRole('button', { name: 'Get started', exact: true }).click();
  const welcome = page.getByRole('dialog', { name: 'Set up generation' });
  await welcome.getByRole('button', { name: 'Use API', exact: true }).waitFor();
  await welcome.getByRole('button', { name: 'Run on your own GPU', exact: true }).waitFor();
  await welcome.getByRole('button', { name: 'Close', exact: true }).click();
  await welcome.waitFor({state: 'detached'});
  if (mobile) {
    await page.getByRole('button', { name: 'Menu', exact: true }).tap();
    await page.locator('.drawer').waitFor();
    await links(page, queue, 'phone menu', '.drawer a[href]');
  } else {
    for (const trigger of await page.locator('.top nav a[aria-expanded]').all()) {
      await trigger.press('ArrowDown');
      await page.locator('.mega').waitFor();
      for (const more of await page.locator('.mega button[aria-expanded]').all()) await more.click();
      await links(page, queue, 'desktop menu', '.mega a[href]');
      await page.keyboard.press('Escape');
      await page.locator('.mega').waitFor({state: 'detached'});
    }
  }
}

async function inspect(page) {
  // The MCP connection is a persistent event stream. Wait for the app, not network idle.
  await page.waitForFunction(() => {
    const main = document.querySelector('main#main');
    if (!main || main.querySelector('.page-wait') || !main.checkVisibility({opacityProperty: true, visibilityProperty: true})) return false;
    const text = main.innerText.trim();
    return text && !/^(Loading|Opening|Finding)[^\n]*…$/i.test(text);
  });
  if (await page.locator('.room-window iframe').count()) {
    await page.locator('.room-controls input, .room-controls [role=alert]').first().waitFor({timeout: 30000});
    const error = page.locator('.room-controls [role=alert]');
    if (await error.count()) throw Error(await error.innerText());
  }
  await page.evaluate(() => document.fonts.ready);
  const main = page.locator('main#main');
  const text = (await main.innerText()).trim();
  if (!text || !await main.isVisible()) throw Error('Empty screen');
  const error = /There is no page here|This page stopped working|No (app|studio) with that name|(Effect|Plugin) unavailable|This (creator|project) is unavailable|is not in this browser|This project is missing on this device/i;
  if (error.test(text)) throw Error(text.slice(0, 300));
}

async function checkWidth(browser, width, height, mobile) {
  const context = await browser.newContext({viewport: {width, height}, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce'});
  const queue = new Map(screens.map(route => [route, 'main']));
  let number = 0;
  try {
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      fail('Unexpected external request ' + route.request().url());
      return route.abort();
    });
    for (const [route, from] of queue) {
      if (helper.exitCode !== null || helper.signalCode) throw Error('Studio exited during screen checks');
      const label = `${width}px #/${route} (from ${from})`;
      const name = String(++number).padStart(3, '0') + '-' + (route || 'start').replace(/[^a-z0-9-]/gi, '-').slice(0, 90);
      const path = join(output, String(width), name + '.jpg');
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('crash', () => fail(label + ' crashed'));
      page.on('pageerror', e => fail(label + ' ' + (e.stack || e.message)));
      page.on('console', m => { if (m.type() === 'error') fail(label + ' ' + m.text()); });
      page.on('response', r => { if (r.status() >= 400) fail(`${label} HTTP ${r.status()} ${r.url()}`); });
      try {
        await page.goto(origin + '/' + (route ? '#/' + route : ''));
        await inspect(page);
        await page.screenshot({path, quality: 85, animations: 'disabled'});
        await links(page, queue, '#/' + route);
        if (!route) await navigation(page, queue, mobile);
      } catch (error) {
        fail(label + ' ' + error.message);
        await page.screenshot({path, timeout: 3000}).catch(() => {});
      } finally {
        await page.close();
      }
      if (number % 25 === 0) console.log(width, number, 'of', queue.size, 'screens');
    }
    console.log(width, number, 'screens checked');
  } finally {
    await context.close();
  }
}

async function checkDocument(url, from) {
  // Some documentation sites reject HEAD. Confirm with GET and discard the body.
  try {
    let response = await fetch(url, {method: 'HEAD', signal: AbortSignal.timeout(10000)});
    if (!response.ok) {
      response = await fetch(url, {signal: AbortSignal.timeout(10000)});
      await response.body?.cancel();
    }
    if (response.ok) return;
    const message = `${from} links to ${url} (HTTP ${response.status})`;
    if (new URL(url).origin !== origin && [401, 403, 429].includes(response.status)) console.warn('Access restricted:', message);
    else fail(message);
  } catch (error) {
    fail(`${from} links to ${url} (${error.cause || error.message})`);
  }
}

await mkdir(output, {recursive: true});
const helper = fork('apps/runner/src/main.ts', {cwd: root});
let browser;
try {
  await Promise.race([
    once(helper, 'message', {signal: AbortSignal.timeout(30000)}),
    once(helper, 'exit').then(([code]) => { throw Error('Studio exited before startup: ' + code); }),
  ]);
  browser = await chromium.launch({headless: true});
  // STUDIO_SCREEN=desktop or phone visits one of the two, so that they can run at the same time.
  const only = process.env.STUDIO_SCREEN;
  if (only && !['desktop', 'phone'].includes(only)) throw Error('STUDIO_SCREEN is desktop or phone.');
  if (only !== 'phone') await checkWidth(browser, 1440, 900, false);
  if (only !== 'desktop') await checkWidth(browser, 390, 844, true);
  const urls = [...documents];
  for (let i = 0; i < urls.length; i += 4)
    await Promise.all(urls.slice(i, i + 4).map(([url, from]) => checkDocument(url, from)));
} finally {
  helper.kill();
  await browser?.close();
}
