import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { bridge } from '../src/bridge.ts';
import { LIMIT, OFFLINE } from '../src/mcp.ts';
import { createHelper } from '../src/server.ts';

const server = createHelper({ speech: { voices: async () => [], speak: async () => Buffer.alloc(0) }, origins: ['https://example.org'] });
let base = ''; let token = ''; let ticket = '';
const post = (path: string, data: unknown, headers: Record<string, string> = {}, method = 'POST') =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, ...(method === 'POST' ? { body: typeof data === 'string' ? data : JSON.stringify(data) } : {}) });
const api = (path: string, data: unknown = {}) => post('/api/mcp/' + path, data, { origin: base, authorization: 'Bearer ' + ticket });
const mcp = (data: unknown, headers: Record<string, string> = {}) => post('/mcp', data, { authorization: 'Bearer ' + token, accept: 'application/json, text/event-stream', ...headers });
const message = (method: string, params: object = {}) => ({ jsonrpc: '2.0', id: 0, method, params });
const tool = (name: string, args: unknown = {}) => message('tools/call', { name, arguments: args });
const init = message('initialize', { clientInfo: { name: 'test', version: '1' }, capabilities: {}, protocolVersion: '2025-11-25' });
before(async () => {
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  ({ token, ticket } = await (await api('setup')).json());
});
after(() => { server.close(); server.closeAllConnections(); });

test('limits settings to the helper page and separates bridge and MCP permissions', async () => {
  assert.match(token, /^[0-9a-f]{64}$/); assert.notEqual(ticket, token); assert.notEqual(token, bridge().setup.token);
  for (const origin of ['null', 'https://example.org', 'http://localhost:5187', 'http://127.0.0.1:42']) {
    assert.equal((await post('/api/mcp/setup', {}, { origin })).status, 403);
  }
  assert.equal((await post('/api/mcp/setup', {})).status, 403);
  assert.equal((await post('/api/mcp/events', {}, { origin: base, authorization: 'Bearer ' + token })).status, 401);
  for (const auth of ['', 'Bearer ' + ticket, token]) assert.equal((await post('/mcp', init, { authorization: auth })).status, 401);
  assert.equal((await mcp(init, { origin: 'https://other.example' })).status, 403);
  assert.equal((await post('/mcp', {}, { authorization: 'Bearer ' + token }, 'GET')).status, 405);
  assert.equal((await mcp(init, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await mcp(init, { accept: 'text/html' })).status, 406);
  assert.equal((await mcp('x'.repeat(LIMIT + 1))).status, 413);
  assert.equal((await api('reply', 'x'.repeat(512001))).status, 413);
  assert.equal((await api('reply', { id: 'unknown', text: 'a', isError: false })).status, 400);
});
test('negotiates legacy versions and accepts notifications without a body', async () => {
  const first = await (await mcp(init)).json(); assert.equal(first.result.protocolVersion, '2025-11-25'); assert.deepEqual(first.result.capabilities.tools, {});
  const notification = await mcp({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notification.status, 202); assert.equal(await notification.text(), '');
  assert.deepEqual(await (await mcp(message('ping'))).json(), { id: 0, jsonrpc: '2.0', result: {} });
  const { result } = await (await mcp(message('tools/list'))).json();
  assert.deepEqual(result.tools.map((t: { name: string }) => t.name), [
    'list_projects', 'read_project', 'create_project', 'change_shot', 'list_library', 'list_models', 'make_image', 'make_video', 'check_job', 'open',
    'list_access', 'estimate_cost', 'resume_job', 'stop_job', 'get_result', 'list_memories', 'save_memory', 'delete_memory',
    'list_timelines', 'read_timeline', 'trim_clip', 'open_layers', 'open_music', 'open_3d',
  ]);
  for (const t of result.tools) assert.equal(t.inputSchema.additionalProperties, false);
  const offline = await (await mcp(tool('list_library'))).json();
  assert.equal(offline.result.isError, true); assert.equal(offline.result.content[0].text, OFFLINE);
});
test('supports current discovery, metadata, mirrored headers and error status codes', async () => {
  const version = '2026-07-28';
  const modern = (method: string, extra = {}, headers = {}, v = version) => mcp(message(method, { ...extra, _meta: { 'io.modelcontextprotocol/protocolVersion': v, 'io.modelcontextprotocol/clientCapabilities': {} } }), { 'mcp-method': method, 'mcp-protocol-version': v, ...headers });
  const { result } = await (await modern('server/discover')).json();
  assert.equal(result.resultType, 'complete'); assert.ok(result.supportedVersions.includes(version)); assert.ok(result.capabilities.tools);
  const unsupported = await modern('ping', {}, {}, '2099-01-01'); assert.equal(unsupported.status, 400); assert.equal((await unsupported.json()).error.code, -32022);
  const miss = await modern('tools/call', { name: 'list_projects' }, { 'mcp-name': 'read_project' }); assert.equal(miss.status, 400); assert.equal((await miss.json()).error.code, -32020);
  const call = await modern('tools/call', { name: 'list_projects' }, { 'mcp-name': 'list_projects' }); assert.equal((await call.json()).result.resultType, 'complete');
  assert.equal((await modern('absent')).status, 404);
  assert.equal((await mcp(message('ping'), { 'mcp-protocol-version': version })).status, 400);
});
test('distinguishes protocol errors from invalid tool inputs', async () => {
  for (const [data, code] of [['{', -32700], [[], -32600], [{ ...init, id: null }, -32600], [message('missing'), -32601], [message('initialize'), -32602], [tool('bogus'), -32602], [tool('make_video', []), -32602]] as const) {
    const { error } = await (await mcp(data)).json(); assert.equal(error.code, code);
  }
  for (const args of [{}, { prompt: ' ' }, { prompt: 'hi', seconds: -1 }, { prompt: 'hi', extra: {} }, { prompt: 'hi', seconds: 2.5 }]) {
    const { result } = await (await mcp(tool('make_video', args))).json(); assert.equal(result.isError, true); assert.match(result.content[0].text, /fields/);
  }
});

async function page() {
  const stream = await api('events'); const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  async function next() {
    while (!buffer.includes('\n\n')) { const part = await reader.read(); assert.ok(!part.done); buffer += part.value; }
    const end = buffer.indexOf('\n\n'); const line = buffer.slice(0, end); buffer = buffer.slice(end + 2); return line;
  }
  assert.equal(await next(), ': ready');
  return { event: async () => JSON.parse((await next()).slice(6)), close: () => reader.cancel() };
}
test('correlates out-of-order replies, ignores duplicate replies and never reassigns a lost call', { timeout: 5000 }, async () => {
  const old = await page(); const newest = await page();
  try {
    const one = mcp(tool('list_projects')); const a = await newest.event();
    const two = mcp(tool('make_image', { prompt: 'moon' })); const b = await newest.event();
    assert.notEqual(a.id, b.id); assert.equal(b.args.prompt, 'moon');
    const answer = { id: b.id, text: 'declined', isError: true };
    assert.ok((await api('reply', answer)).ok); assert.equal((await api('reply', answer)).status, 400);
    assert.equal((await (await two).json()).result.content[0].text, 'declined');
    await newest.close(); assert.match((await (await one).json()).result.content[0].text, /closed/);
    const three = mcp(tool('list_library')); const c = await old.event(); assert.equal(c.name, 'list_library');
    await api('reply', { id: c.id, text: '[]', isError: false }); assert.equal((await (await three).json()).result.isError, false);
  } finally { await old.close(); }
});
test('stdio speaks newline JSON with bounded input and forwards a real call to the same page', { timeout: 5000 }, async () => {
  const tab = await page();
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/stdio.ts', import.meta.url))], { env: { STUDIO_HELPER_PORT: new URL(base).port, STUDIO_HELPER_TOKEN: token } });
  let output = ''; child.stdout.on('data', (data) => { output += data; });
  try {
    child.stdin.write('x'.repeat(LIMIT + 10) + '\n{\n' + JSON.stringify(init) + '\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    child.stdin.write(JSON.stringify({ ...tool('list_projects'), id: 'studio' }) + '\n');
    const event = await tab.event(); assert.equal(event.name, 'list_projects');
    await api('reply', { id: event.id, text: 'films', isError: false }); child.stdin.end();
    const [code] = await once(child, 'close'); assert.equal(code, 0);
    const lines = output.trim().split('\n').map((l) => JSON.parse(l)); assert.equal(lines.length, 4);
    assert.equal(lines[0].error.code, -32600); assert.equal(lines[1].error.code, -32700);
    assert.ok(lines[2].result.capabilities.tools); assert.equal(lines[3].id, 'studio'); assert.equal(lines[3].result.content[0].text, 'films');
  } finally { child.kill(); await tab.close(); }
});
test('a dropped HTTP call withdraws its approval and late replies are rejected', { timeout: 5000 }, async () => {
  const tab = await page(); const control = new AbortController();
  try {
    const pending = fetch(base + '/mcp', { method: 'POST', signal: control.signal,
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify(tool('make_video', { prompt: 'rain' })) });
    const event = await tab.event(); control.abort();
    await assert.rejects(pending, { name: 'AbortError' }); assert.deepEqual(await tab.event(), { cancel: event.id });
    assert.equal((await api('reply', { id: event.id, text: 'late', isError: false })).status, 400);
  } finally { await tab.close(); }
});
