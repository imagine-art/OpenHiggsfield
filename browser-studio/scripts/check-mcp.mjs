// Final-phase check for the local, guide-based connection screens. Requires built browser assets.
// Exercise the real loopback bridge. Never submit to a model or record a private token.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { createHelper } from '../apps/runner/src/server.ts';

const run = promisify(execFile);
const folder = fileURLToPath(new URL('../apps/web/dist', import.meta.url));
const cli = fileURLToPath(new URL('../apps/runner/src/cli.ts', import.meta.url));
const dir = process.env.STUDIO_SCREEN_DIR;
if (dir) await mkdir(dir, { recursive: true });
const server = createHelper({ folder, speech: { voices: async () => [], speak: async () => { throw Error('Unexpected speech request'); } } });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const port = String(server.address().port);
const base = 'http://127.0.0.1:' + port;
let browser;
try {
  browser = await chromium.launch({ channel: process.env.SCREEN_BROWSER || 'chrome', headless: true });
  for (const width of [1440, 390]) {
    const mobile = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 844 : 900 }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce',
    });
    const problems = [];
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => problems.push(error.message));
    await page.route('**/*', r => {
      const url = new URL(r.request().url());
      if (url.origin === base && (!url.pathname.startsWith('/api/') || /^\/api\/(mcp|v1)\//.test(url.pathname))) return r.continue();
      problems.push('Unexpected request to ' + url.origin);
      return r.abort();
    });
    const main = page.locator('main');
    const button = name => main.getByRole('button', { name, exact: true });
    const link = name => main.getByRole('link', { name, exact: true });
    const capture = async name => {
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name + ' overflowed');
      const [primary, side] = await main.locator('.mcp-columns > *').evaluateAll(elements =>
        elements.map(e => e.getBoundingClientRect().toJSON()));
      assert.ok(mobile ? side.top >= primary.bottom : side.left >= primary.right, name + ' panels overlap');
      assert.deepEqual(problems, []);
      if (dir) await page.screenshot({ path: join(dir, name + '-' + width + '.jpg'), quality: 85,
        fullPage: true, animations: 'disabled', mask: [main.locator('.mcp pre')] });
    };
    try {
      await page.goto(base + '/#/mcp');
      await main.getByText('Connected to the local helper.', { exact: true }).waitFor();
      await capture('mcp');
      for (const name of ['Cursor', 'Codex', 'ChatGPT Desktop', 'Claude Desktop']) {
        await button(name).click();
        await button('Copy ' + name + ' settings').waitFor();
      }
      const setup = await page.evaluate(async () => (await fetch('/api/mcp/setup', {
        method: 'POST', referrerPolicy: 'strict-origin', headers: { 'content-type': 'application/json' }, body: '{}',
      })).json());
      const env = { STUDIO_HELPER_TOKEN: setup.token, STUDIO_HELPER_PORT: port };
      const command = async (...args) => JSON.parse((await run(process.execPath, [cli, ...args], { env, timeout: 9000 })).stdout);
      const post = (path, body) => fetch(base + path, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + setup.token },
        signal: AbortSignal.timeout(9000), body: JSON.stringify(body),
      });
      const discovery = await command('tools');
      assert.equal(discovery.connected, true);
      assert.ok(discovery.tools.some(t => t.name === 'resume_job'));
      assert.ok((await command('list_models')).items.some(m => m.kind === 'image'));
      assert.equal((await post('/api/v1/tools/list_memories', {})).status, 403);
      const share = main.getByRole('switch', { name: 'Share preferences with the assistant' });
      await share.click();
      await main.locator('[role=switch][aria-label="Share preferences with the assistant"][aria-checked=true]').waitFor();
      page.once('dialog', dialog => dialog.accept());
      const note = await command('save_memory', '--text', 'Use daylight for landscape photos.');
      const listed = await (await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_memories' } })).json();
      assert.deepEqual(listed.result.structuredContent.items, [note]);
      page.once('dialog', dialog => dialog.accept());
      await command('delete_memory', '--id', note.id);
      assert.deepEqual((await (await post('/api/v1/tools/list_memories', {})).json()).items, []);
      await link('Command line').click();
      await main.getByRole('heading', { name: 'Studio command line' }).waitFor();
      await capture('cli');
      await link('API').click();
      await main.getByRole('heading', { name: 'Studio API' }).waitFor();
      await capture('studio-api');
      await button('Show available tools').click();
      await button('Estimate cost').click();
      const reply = main.locator('pre[aria-label="Tool reply"]');
      await reply.waitFor();
      assert.equal(JSON.parse(await reply.innerText()).estimateUsd, 0);
      await capture('studio-api-estimate');
      await main.locator('.mcp-console select').selectOption('create_project');
      await button('Create project').click();
      await reply.waitFor();
      const created = JSON.parse(await reply.innerText());
      assert.ok((await command('list_projects')).items.some(p => p.id === created.id));
      await command('open', '--id', created.id);
      await page.waitForURL(base + '/#/cinema/' + created.id);
      await page.goto(base + '/#/the%20studio-api');
      await button('Disconnect all apps').click();
      await button('Reconnect').waitFor();
      assert.equal((await post('/api/v1/tools', {})).status, 401);
      await button('Reconnect').click();
      await button('Disconnect all apps').waitFor();
      assert.equal((await post('/api/v1/tools', {})).status, 401);
      await share.click();
      await main.locator('[role=switch][aria-label="Share preferences with the assistant"][aria-checked=false]').waitFor();
      await link('Assistant').click();
      await button('Claude Desktop').waitFor();
      assert.deepEqual(problems, []);
    } finally { await page.close(); }
  }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
