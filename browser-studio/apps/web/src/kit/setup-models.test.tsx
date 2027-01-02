// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LOCAL_MODELS, type Device } from '@openhiggsfield/providers';
import { localContext, readLauncher } from './launcher.ts';
import { bestMatch, discover, goals, runnerOptions, workflowReady } from './setup-models.ts';
import { QuickSetup } from './quick-setup.tsx';

const location = new URL('http://127.0.0.1:4678/');
const config = { origin: 'http://127.0.0.1:40802', comfy: location.origin + '/__comfy', token: 'launcher-only' };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('only pairs the trusted local launcher, local runner and same-origin proxy', () => {
  expect(readLauncher(location, config)).toEqual(config);
  expect(readLauncher(new URL('https://example.com/'), config)).toBeUndefined();
  for (const origin of ['http://127.0.0.1:7800/to', 'http://127.0.0.1:4800@example.com', 'https://127.0.0.1:8789', 'http://localhost:8789'])
    expect(readLauncher(location, { ...config, origin })).toBeUndefined();
  expect(readLauncher(location, { ...config, comfy: config.origin + '/__comfy' })).toBeUndefined();
  expect(readLauncher(location, { ...config, token: '' })).toBeUndefined();
});

it('marks only same-origin proxy requests and never forwards credentials on redirects', async () => {
  const send = vi.fn(() => Promise.resolve(Response.json({})));
  vi.stubGlobal('fetch', send);
  const request = localContext(config.comfy, config.comfy).fetch!;
  await request(config.comfy + '/system_stats');
  await request(config.comfy + '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
  expect(send).toHaveBeenCalledTimes(2);
  for (const [, init] of send.mock.calls as unknown as [string, RequestInit][]) {
    const headers = new Headers(init.headers);
    expect(headers.get('X-Open-Studio')).toBe('1');
    expect(headers.has('Authorization')).toBe(false);
    expect(init.redirect).toBe('error');
  }
  expect(() => request(config.comfy + '/../private')).toThrow();
  expect(() => request(config.origin + '/status')).toThrow();
  expect(localContext(config.origin, config.comfy).fetch).toBeUndefined();
});

it('requires a known workflow with a complete file inventory for each goal', () => {
  expect(goals.map(g => g.id).sort()).toEqual(LOCAL_MODELS.map(m => m.id).sort());
  const ready = { nodes: 3, unknown: [], files: [{ name: 'x', status: 'installed' as const }] };
  expect(workflowReady(ready)).toBe(true);
  expect(workflowReady({ ...ready, unknown: ['Loader'] })).toBe(false);
  expect(workflowReady({ ...ready, files: [] })).toBe(false);
  for (const status of ['unknown', 'missing'] as const)
    expect(workflowReady({ ...ready, files: [...ready.files, { name: 'y', status }] })).toBe(false);
});

it('requires the paired runner and its recommendation to agree about installed checkpoints', () => {
  const name = 'v1-5-pruned-emaonly.safetensors';
  const status: Device = {
    gpu: 'Test', memoryGB: 16, vramGB: 4, diskGB: 20, reason: '', comfy: true, installing: false, progress: 0,
    models: ['other.ckpt', name], recommendation: { id: 'sd15', name, url: '', license: '', gb: 4.3, installed: true }
  };
  expect(runnerOptions(status).map(m => m.available)).toEqual([true, false]);
  expect(runnerOptions({ ...status, comfy: false })).toEqual([]);
  expect(runnerOptions({ ...status, installing: true })).toEqual([]);
  expect(runnerOptions({ ...status, models: ['other.ckpt'] })[0]?.available).toBe(false);
});

it('checks local metadata without uploading input or generating and warns about insufficient video memory', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    urls.push(url);
    if (init?.method && init.method !== 'GET') throw Error('Unexpected request.');
    if (url.endsWith('/system_stats')) return Response.json({ devices: [{ name: 'Test', vram_total: 4 * 2 ** 30 }] });
    return Response.json({});
  });
  const result = await discover(goals[1], new AbortController().signal);
  expect(result.engine).toBe(true);
  expect(result.options).toMatchObject([{ available: false, memoryWarning: true }]);
  expect(urls.length).toBeGreaterThan(1);
  expect(urls.every(url => /\/(system_stats|object_info\/[^/]+)$/.test(url))).toBe(true);
});

it('opens on two plain-language choices without probing or showing the advanced form', () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  render(<QuickSetup><input placeholder="Pairing token" /></QuickSetup>);
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  expect(screen.getByRole('button', { name: 'Run on your own GPU' })).toBeTruthy();
  expect(screen.queryByPlaceholderText('Pairing token')).toBeNull();
  click('Use API');
  const names = screen.getAllByRole('button').map(b => b.textContent).join(' ');
  expect(names).toMatch(/ImagineArt.*40% less than fal.*OpenRouter.*fal.*Replicate/);
  click('Text provider & API key');
  expect(screen.getByLabelText('Text provider')).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  click('Advanced');
  expect(screen.getByPlaceholderText('Pairing token')).toBeTruthy();
});

it('never selects manual checkpoints automatically, even when an older runner recommends one', () => {
  const older = { id: 'sdxl', name: 'sd_xl_base_1.0.safetensors', url: '', license: 'Open RAIL-M', gb: 6.9, installed: true };
  const current = { id: 'z-image', name: 'Z-Image Turbo', url: 'https://huggingface.co/Comfy-Org/z_image_turbo', license: 'Apache-2.0', gb: 12.2, installed: true };
  const status: Device = {
    gpu: 'Test', memoryGB: 24, vramGB: 24, diskGB: 100, reason: '', comfy: true, installing: false, progress: 0,
    models: [older.name], recommendation: older
  };
  expect(bestMatch(runnerOptions(status))).toBeUndefined();
  const paired = { ...status, recommendation: current, manualOptions: [older] };
  expect(bestMatch(runnerOptions(paired))).toBeUndefined();
  const installed = { ...paired, models: [older.name, current.name] };
  const options = runnerOptions(installed);
  expect(options.find(opt => opt.model.id === older.name)).toMatchObject({ available: true, manual: true });
  expect(bestMatch(options)?.model.id).toBe(current.name);
  expect(bestMatch(runnerOptions({ ...installed, recommendation: { ...current, installed: false } }))).toBeUndefined();
});
it('compares matching video rates and offers the video setup command', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('No GPU server')));
  render(<QuickSetup kind="video">{null}</QuickSetup>);
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  click('Use API');
  expect(screen.getByText(/Kling 2.6 Pro/)).toBeTruthy();
  const rows = screen.getAllByRole('button').map(b => b.textContent).join(' ');
  expect(rows).toMatch(/ImagineArt.*\$0.042.*40% less than fal.*fal.*\$0.07.*Replicate/);
  click('Back');
  click('Run on your own GPU');
  expect(await screen.findByText('node runtime/setup-gpu.mjs video')).toBeTruthy();
});
