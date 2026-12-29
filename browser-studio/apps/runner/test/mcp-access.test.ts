import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { bridge } from '../src/bridge.ts';
import { cli, downloadResult } from '../src/cli.ts';
import { mcpApi } from '../src/mcp-api.ts';
import { rpc } from '../src/mcp.ts';

const signal = new AbortController().signal;
function request(mcp: ReturnType<typeof bridge>, url: string, data = {}, token = mcp.setup.token) {
  let status = 0;
  let body = '';
  const req = { url, headers: { authorization: 'Bearer ' + token } } as IncomingMessage;
  const res = Object.assign(new EventEmitter(), {
    writeHead(code: number) { status = code; },
    end(text: string) { body = text; },
  }) as unknown as ServerResponse;
  return mcpApi(req, res, mcp, JSON.stringify(data)).then(() => ({ status, body: JSON.parse(body) }));
}

test('discovery exposes only scopes, descriptions and the fields accepted by both transports', async () => {
  const mcp = bridge();
  const { body } = await request(mcp, '/api/v1/tools');
  assert.equal(body.connected, false);
  assert.ok(!JSON.stringify(body).includes(mcp.setup.token));
  assert.ok(!JSON.stringify(body).includes(mcp.setup.ticket));
  assert.equal(body.tools.find((t: {name:string}) => t.name === 'list_memories').enabled, false);
  assert.equal((await request(mcp, '/api/v1/tools/get_result', { jobId: 'film' })).status, 403);
  assert.equal((await request(mcp, '/api/v1/tools/make_image', { prompt: 'boat', surprise: 1 })).status, 400);
  assert.equal((await request(mcp, '/api/v1/tools/list_access')).status, 200);
  assert.equal((await request(mcp, '/api/mcp/access', { enabled: false, scopes: [], revision: 0 })).status, 401);
  const out = await rpc(JSON.stringify({ id: 3, jsonrpc: '2.0', method: 'tools/call', params: { name: 'list_access' } }), mcp.call, signal);
  assert.deepEqual(JSON.parse(JSON.stringify(out.body)).result.structuredContent, mcp.permissions());
});

test('a revoked permission withdraws pending consent, rejects late answers and invalidates old tokens', async () => {
  const mcp = bridge();
  const frames: string[] = [];
  const stream = Object.assign(new EventEmitter(), {
    writeHead() {}, write(frame: string) { frames.push(frame); },
  }) as unknown as ServerResponse;
  mcp.connect(stream);
  try {
    const stale = mcp.setup.token;
    const task = mcp.call('make_video', { prompt: 'boat' }, signal);
    const { id } = JSON.parse(frames[1]!.slice(6));
    const access = { revision: 0, enabled: true, scopes: ['read', 'memory'] };
    assert.equal((await request(mcp, '/api/mcp/access', access, mcp.setup.ticket)).status, 200);
    assert.equal((await task).isError, true);
    assert.equal(JSON.parse(frames[2]!.slice(6)).cancel, id);
    assert.equal(mcp.reply({ id, text: 'late', isError: false }), false);
    assert.equal((await request(mcp, '/api/mcp/access', access, mcp.setup.ticket)).status, 409);
    assert.match((await mcp.call('make_video', { prompt: 'boat' }, signal)).text, /denied/);
    const memory = request(mcp, '/api/v1/tools/save_memory', { text: 'Use blue' });
    const pending = JSON.parse(frames.at(-1)!.slice(6));
    assert.equal(pending.name, 'save_memory');
    assert.ok(mcp.reply({ id: pending.id, text: '{"id":"one"}', isError: false }));
    assert.deepEqual((await memory).body, { id: 'one' });
    assert.ok(mcp.access({ ...access, revision: 1, enabled: false }));
    assert.notEqual(mcp.setup.token, stale);
    assert.ok(mcp.access({ ...access, revision: 2, enabled: true }));
    assert.equal((await request(mcp, '/api/v1/tools', {}, stale)).status, 401);
    assert.equal((await request(mcp, '/api/v1/tools')).status, 200);
  } finally { stream.emit('close'); }
});

test('the CLI matches MCP schemas, preserves prompt text and refuses unsupported fields', async () => {
  const send = async (name: string, args: object) => ({ name, args });
  assert.deepEqual(await cli(['estimate_cost', '--kind=video', '--prompt', '12', '--seconds', '5'], send),
    { name: 'estimate_cost', args: { kind: 'video', prompt: '12', seconds: 5 } });
  await assert.rejects(cli(['make_video', '--prompt', 'one', '--seconds', '1.5'], send), /fields/);
  await assert.rejects(cli(['list_library', '--url', 'ignored'], send), /Unknown option/);
  await assert.rejects(cli(['save_memory', '--text', 'a'.repeat(501)], send), /fields/);
});

test('downloads append verified chunks, preserve existing files and clean up incomplete transfers', async () => {
  const folder = await mkdtemp(join(process.cwd(), '.mcp-test-'));
  const file = join(folder, 'art');
  const send = async (_: string, { jobId, offset }: Record<string, unknown>) => ({
    jobId, offset, size: 6, data: Buffer.from(!offset ? 'abc' : 'def').toString('base64'), nextOffset: !offset ? 3 : undefined,
  });
  try {
    await cli(['download', '--jobId', 'art', '--output', file], send);
    await assert.rejects(downloadResult('art', file, send), /EEXIST/);
    assert.equal(await readFile(file, 'utf8'), 'abcdef');
    await assert.rejects(downloadResult('art', file + '2', async () => ({})), /changed/);
    await assert.rejects(readFile(file + '2'), /ENOENT/);
  } finally { await rm(folder, { recursive: true }); }
});
