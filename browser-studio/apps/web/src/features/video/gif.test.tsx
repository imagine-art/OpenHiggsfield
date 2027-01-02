// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { creations } from '@openhiggsfield/studio-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as media from '../../kit/media.ts';
import { ClipToGif, fileSize } from './gif.tsx';

const clipToGif = vi.hoisted(() => vi.fn());
vi.mock('@openhiggsfield/on-device', () => ({ clipToGif }));
vi.mock('../../kit/duration.ts', () => ({ lengthOfMedia: async () => 5 }));
beforeEach(() => {
  creations.ready.set(true); clipToGif.mockReset();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
  vi.spyOn(media, 'fromCreation').mockResolvedValue({ blob: new Blob(['x'], { type: 'video/mp4' }), url: 'blob:clip', name: 'Sea.mp4', kind: 'video' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const open = async () => { render(<ClipToGif query={new URLSearchParams('use=sea')}/>); await screen.findByLabelText('The chosen part of your clip'); };
const slide = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });

it('keeps the chosen part inside the clip and passes on every setting', async () => {
  clipToGif.mockResolvedValue({ blob: new Blob([new Uint8Array(2_340_000)], { type: 'image/gif' }), width: 720, height: 405, frames: 9, seconds: 2 });
  await open();
  slide('Length', '4'); slide('Start', '3');
  expect((screen.getByLabelText('Length') as HTMLInputElement).value).toBe('2');
  fireEvent.click(screen.getByRole('tab', { name: 'Large' }));
  fireEvent.click(screen.getByRole('tab', { name: '20 fps' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Back and forth' }));
  fireEvent.click(screen.getByText('Make GIF'));
  expect(await screen.findByText('2.3 MB')).toBeTruthy();
  expect(clipToGif.mock.calls[0]![1]).toEqual({ from: 3, length: 2, size: 720, delay: 5, loop: 'bounce' });
  expect(creations.items.get()[0]).toMatchObject({ kind: 'image', modelName: 'GIF', prompt: 'GIF · Sea.mp4' });
  slide('Length', '1');
  expect(screen.queryByText('2.3 MB')).toBeNull();
  expect(screen.getByText('Make GIF')).toBeTruthy();
});
it('says what went wrong and can be stopped', async () => {
  clipToGif.mockRejectedValueOnce(Error('This browser cannot draw that clip. Try an MP4.'));
  await open();
  fireEvent.click(screen.getByText('Make GIF'));
  expect((await screen.findByRole('alert')).textContent).toMatch(/cannot draw that clip/);
  clipToGif.mockImplementationOnce((_f, _s, signal: AbortSignal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))));
  fireEvent.click(screen.getByText('Make GIF'));
  fireEvent.click(await screen.findByText('Stop'));
  expect(await screen.findByText('Make GIF')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});
it('writes file sizes the way file managers do', () => {
  expect([300, 45_600, 2_340_000].map(fileSize)).toEqual(['1 KB', '46 KB', '2.3 MB']);
});
