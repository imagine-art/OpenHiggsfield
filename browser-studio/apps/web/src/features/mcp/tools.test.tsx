// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Creation } from '@openhiggsfield/contracts';
import { providerById } from '@openhiggsfield/providers';
import { addClip, creations, edits, isRunning, newEdit, previewAsset, sources } from '@openhiggsfield/studio-core';
import { listMemories, saveMemory } from '../../kit/agent-memory.ts';
import { connection, connectPage } from '../../kit/mcp.ts';
import { execute } from '../../kit/mcp-tools.ts';
import { parse } from '../../kit/router.ts';
import { modelLists } from '../../kit/studio.ts';
import Mcp from './index.tsx';

const signal = new AbortController().signal;
const call = (name: string, args: Parameters<typeof execute>[1] = {}) => execute(name, args, signal, Infinity);
const item: Creation = { id: 'job', model: 'm', modelName: 'Local', provider: 'comfyui', status: 'failed',
  kind: 'image', prompt: 'Harbor', from: 'mcp', createdAt: 42 };
beforeEach(() => {
  sources.set({ comfyui: { key: 'private-account', on: true, url: '', remember: false } });
  connection.set(undefined);
  creations.items.set([]);
  edits.items.set([]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('estimates the connected model without generating or exporting source credentials', async () => {
  modelLists.set({ comfyui: { state: 'ready', models: [{ name: 'Local', provider: 'comfyui', id: 'm', maker: '',
    output: 'image', about: '', promptRequired: true, extras: [], slots: {} }] } });
  const generate = vi.spyOn(providerById('comfyui')!, 'generate');
  const estimate = await call('estimate_cost', { kind: 'image', prompt: 'Harbor' });
  expect(JSON.parse(estimate.text)).toMatchObject({ model: 'm', estimateUsd: 0, basis: 'local' });
  expect(estimate.text).not.toContain('private-account');
  expect(generate).not.toHaveBeenCalled();
});

it('resumes a saved handle exactly once, hides the handle, and stops waiting with the original provider', async () => {
  const provider = providerById('comfyui')!;
  const generate = vi.spyOn(provider, 'generate');
  const resume = vi.spyOn(provider, 'resume').mockImplementation(async (_, ctx) =>
    new Promise((_, reject) => ctx.signal?.addEventListener('abort', () => reject(ctx.signal?.reason))));
  creations.items.set([{ ...item, handle: { url: 'private-job-url' }, note: 'resume' }]);
  const check = await call('check_job', { jobId: 'job' });
  expect(check.text).not.toContain('private-job-url');
  expect(JSON.parse(check.text).canResume).toBe(true);
  expect((await call('resume_job', { jobId: 'job' })).isError).toBe(false);
  expect((await call('resume_job', { jobId: 'job' })).text).toMatch(/alreadyRunning/);
  await waitFor(() => expect(resume).toHaveBeenCalledOnce());
  expect(generate).not.toHaveBeenCalled();
  expect((await call('stop_job', { jobId: 'job' })).isError).toBe(false);
  await waitFor(() => expect(isRunning('job')).toBe(false));
});

it('exports exact file bytes in bounded chunks and hands off the same library picture to two editors', async () => {
  const bytes = new Uint8Array(300000).map((_, i) => i % 251);
  const photo = previewAsset(new Blob([bytes], { type: 'image/png' }));
  try {
    creations.items.set([{ ...item, assetId: photo.id, status: 'done' }]);
    const first = JSON.parse((await call('get_result', { jobId: 'job' })).text);
    expect(first.nextOffset).toBe(192 * 1024);
    const last = JSON.parse((await call('get_result', { jobId: 'job', offset: first.nextOffset })).text);
    expect(last.nextOffset).toBeUndefined();
    expect(Buffer.concat([Buffer.from(first.data, 'base64'), Buffer.from(last.data, 'base64')]).equals(bytes)).toBe(true);
    expect((await call('get_result', { jobId: 'job', offset: bytes.length })).isError).toBe(true);
    await call('open_layers', { id: 'job' });
    expect(location.hash).toBe('#/layers?use=job');
    await call('open_3d', { id: 'job' });
    expect(location.hash).toBe('#/image-to-3d?use=job');
  } finally { photo.release(); }
});

it('shares acknowledged preferences with the assistant and respects refusal and deletion', async () => {
  const initial = await saveMemory('Lavender');
  expect((await call('list_memories')).text).toContain('Lavender');
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  expect((await call('delete_memory', { id: initial.id })).isError).toBe(true);
  expect(await listMemories()).toContainEqual(initial);
  confirm.mockReturnValue(true);
  await call('save_memory', { id: initial.id, text: 'Cobalt' });
  expect(await listMemories()).toContainEqual({ id: initial.id, text: 'Cobalt' });
  await call('delete_memory', { id: initial.id });
  expect((await call('list_memories')).text).not.toContain(initial.id);
});

it('preserves the old timeline and trims only the new copy', async () => {
  const edit = addClip(newEdit('Tide'), { kind: 'video', length: 6, full: 6, assetId: 'a', name: 'Boat' });
  await edits.save(edit);
  const args = { id: edit.id, clipId: edit.clips[0]!.id, start: 2, durationSec: 3 };
  expect((await call('trim_clip', { ...args, durationSec: 8 })).isError).toBe(true);
  const copy = JSON.parse((await call('trim_clip', args)).text);
  expect(edits.find(copy.id)?.clips[0]).toMatchObject({ from: 2, length: 3 });
  expect(edits.find(edit.id)).toEqual(edit);
  expect((await call('read_timeline', { id: copy.id })).text).not.toContain('assetId');
});

it('uses private access updates and a separate client credential for live tool requests across all routes', async () => {
  for (const route of ['the%20studio-api', 'the-studio-api', 'api']) expect(parse(route).full).toBe('mcp/api');
  expect(parse('cli').full).toBe('mcp/cli');
  const settings = { command: 'node', ticket: 'bridge', token: 'client', script: '/stdio.ts', cli: '/cli.ts',
    enabled: true, revision: 0, scopes: ['read'] };
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const events = new ReadableStream<Uint8Array>({ start(c) { stream = c; } });
  const requests: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    requests.push(path + ' ' + new Headers(init.headers).get('authorization'));
    switch (path) {
      case '/api/mcp/setup': return Response.json(settings);
      case '/api/mcp/events': return new Response(events, { headers: { 'content-type': 'text/event-stream' } });
      case '/api/mcp/access': {
        const next = JSON.parse(String(init.body));
        return Response.json({ ...next, revision: next.revision + 1, token: 'new' });
      }
      case '/api/v1/tools': return Response.json({ tools: [{ name: 'estimate_cost', title: 'Estimate cost', description: 'Inspect a price',
        inputSchema: { properties: { prompt: {}, kind: {} } }, enabled: true }] });
      case '/api/v1/tools/estimate_cost': return Response.json({ quantity: 1 });
      default: throw Error(path);
    }
  }));
  const { rerender } = render(<Mcp path={['api']} query={new URLSearchParams()} />);
  const running = connectPage();
  await screen.findByText('Connected to the local helper.');
  fireEvent.click(screen.getByRole('button', { name: 'Show available tools' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Estimate cost' }));
  await screen.findByText(/"quantity": 1/);
  expect(requests).toContain('/api/v1/tools/estimate_cost Bearer client');
  rerender(<Mcp path={['cli']} query={new URLSearchParams()} />);
  expect(screen.getByText(/--kind image --prompt/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect all apps' }));
  await screen.findByText('App access is disconnected.');
  expect(requests).toContain('/api/mcp/access Bearer bridge');
  expect(screen.queryByText(/--kind image --prompt/)).toBeNull();
  await act(async () => { stream.close(); await running; });
});
