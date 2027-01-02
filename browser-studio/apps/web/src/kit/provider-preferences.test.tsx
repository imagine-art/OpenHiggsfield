// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { saveSource, sources } from '@openhiggsfield/studio-core';
import { useDraft } from './draft.ts';
import { connect, disconnect, mediaProvider, modelLists, sourceDialog, talkers, textProvider } from './studio.ts';

const initial = modelLists.get();
const key = { key: 'sample-key', url: '', remember: false };
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  for (const id of Object.keys(sources.get())) disconnect(id);
  modelLists.set(initial);
  mediaProvider.set('');
  textProvider.set('');
  sourceDialog.set({ open: false, reason: '' });
  localStorage.clear();
});

it('keeps the prompt and reuses one verified key for another feature without starting a job', async () => {
  const request = vi.fn(async (url: string) => url === '/api/imagineart/connect' ? Response.json({ ready: true }) : Response.json({ data: ['image', 'video'].map(type => ({
    id: type + '-test', name: 'Test', type, inputs: [{ name: 'prompt', kind: 'string', required: true }],
  })) }));
  vi.stubGlobal('fetch', request);
  const image = renderHook(() => useDraft({ kind: 'image', from: 'first', prompt: 'Rainy evening' }));
  await act(async () => { await image.result.current.send(); });
  const setup = sourceDialog.get();
  expect(setup.kind).toBe('image');
  expect(request).not.toHaveBeenCalled();
  await act(async () => {
    await connect('imagineart', key);
    expect(setup.use?.('imagineart')).toBe(true);
    mediaProvider.set('imagineart');
  });
  expect(image.result.current.prompt).toBe('Rainy evening');
  expect(image.result.current.model?.id).toBe('image-test');
  const video = renderHook(() => useDraft({ kind: 'video', from: 'second' }));
  expect(video.result.current.model?.id).toBe('video-test');
  expect(request).toHaveBeenCalledTimes(2);
  expect(sources.get().imagineart?.key).toBe('');
  expect(JSON.stringify(localStorage)).not.toContain(key.key);
});

it('does not persist a failed replacement or overwrite the working key', async () => {
  saveSource('openrouter', { ...key, on: true });
  vi.stubGlobal('fetch', async () => {
    expect(JSON.stringify(localStorage)).not.toContain('bad-key');
    return new Response('Invalid', { status: 401 });
  });
  await expect(connect('openrouter', { ...key, remember: true, key: 'bad-key' })).rejects.toThrow();
  expect(sources.get().openrouter?.key).toBe(key.key);
});

it('uses only the chosen text service and never falls through to a paid key on disconnect', () => {
  saveSource('openrouter', { ...key, on: true });
  saveSource('chat-server', { ...key, key: '', on: true });
  textProvider.set('chat-server');
  expect(talkers().map(p => p.id)).toEqual(['chat-server']);
  disconnect('chat-server');
  expect(talkers()).toEqual([]);
  textProvider.set('openrouter');
  expect(talkers().map(p => p.id)).toEqual(['openrouter']);
});
