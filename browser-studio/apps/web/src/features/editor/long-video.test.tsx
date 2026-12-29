// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { addClip, changeClip, edits, newEdit, newMoment, splitAt } from '@openhiggsfield/studio-core';
import { uninterruptedSource } from '../../kit/edit-renderer/transport.ts';
import { inspectLongVideo, interruptedExport, markExport } from './long-video.tsx';
import Editor from './index.tsx';

const source = { assetId: 'full-source', name: 'Long film', kind: 'video' as const, full: 600, length: 600 };
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

it('keeps the original sample clock through multiple scene splits and invalidates it after trimming', () => {
  const edit = addClip(newEdit(), source);
  const id = edit.clips[0]!.id;
  const divided = splitAt(splitAt(edit, id, 550), id, 4);
  expect(uninterruptedSource(divided)).toBe(source.assetId);
  expect(uninterruptedSource(changeClip(divided, id, { from: 1 }))).toBeUndefined();
  expect(uninterruptedSource(changeClip(divided, id, { length: 3 }))).toBeUndefined();
});

it('restores a ten-minute timeline, its playhead, zoom, active section and interruption notice across remounts', async () => {
  const edit = addClip(newEdit(), source);
  edit.moments = [newMoment('light', 505, 600)];
  await edits.save(edit); edits.ready.set(true);
  const query = new URLSearchParams('tool=moments');
  markExport(edit.id, true);
  render(<Editor path={[edit.id]} query={query} />);
  fireEvent.click(await screen.findByRole('button', { name: /1\. Relight/ }, { timeout: 4000 }));
  fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '28' } });
  const jump = screen.getByLabelText('Jump to (s)');
  fireEvent.change(jump, { target: {value:'585.25'} });
  fireEvent.blur(jump);
  cleanup();
  render(<Editor path={[edit.id]} query={query} />);
  expect((await screen.findByLabelText('Playhead')).getAttribute('aria-valuenow')).toBe('585.25');
  expect(screen.getByLabelText<HTMLInputElement>('Zoom').value).toBe('28');
  expect(screen.getByRole('button', { name: /1\. Relight/ }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/previous export stopped/)).toBeTruthy();
  fireEvent.click(screen.getByText('Dismiss'));
  expect(interruptedExport(edit.id)).toBe(false);
});

it('checks duration, available storage and large-file audio before saving', async () => {
  const local = await import('@openhiggsfield/on-device');
  const source = vi.spyOn(local, 'movieSource');
  const file = new File(['video'], 'original.mp4', { type: 'video/mp4' });
  Object.defineProperty(file, 'size', { value: 220 * 1024 * 1024 });
  const signal = new AbortController().signal;
  const data = { duration: 600, times: [0], hasAudio: false, audio: undefined };
  source.mockResolvedValue({ ...data, duration: 660 });
  await expect(inspectLongVideo(file, signal)).rejects.toThrow('ten minutes');
  source.mockResolvedValue({ ...data, hasAudio: true });
  await expect(inspectLongVideo(file, signal)).rejects.toThrow('AAC');
  source.mockResolvedValue(data);
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => ({ quota: file.size, usage: 123 }) } });
  await expect(inspectLongVideo(file, signal)).rejects.toThrow('storage');
  Reflect.deleteProperty(navigator, 'storage');
  await expect(inspectLongVideo(file, signal)).resolves.toBe(600);
});
