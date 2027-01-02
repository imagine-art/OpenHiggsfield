// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as media from '../../kit/media.ts';
import { CleanSound, cleanSummary } from './clean-sound.tsx';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const item = (kind: 'audio' | 'video' | 'image') => ({ blob: new Blob(['x']), url: 'blob:' + kind, name: 'Interview', kind, assetId: '' });

it('says what changed and when there was nothing to clean', () => {
  expect(cleanSummary(-40, -58.2)).toBe('Quiet moments are 18 dB quieter.');
  expect(cleanSummary(-40, null)).toBe('The background is now silent.');
  expect(cleanSummary(-40, -41)).toMatch(/^No steady background noise/);
  expect(cleanSummary(-82, -95)).toMatch(/already quiet/);
  expect(cleanSummary(null, null)).toMatch(/already quiet/);
});

it('opens a recording or a video from Library, and explains a missing or unreadable one', async () => {
  const find = vi.spyOn(media, 'fromCreation').mockResolvedValueOnce(item('audio'));
  const open = (id: string) => render(<CleanSound key={id} query={new URLSearchParams({ use: id })}/>);
  open('sound');
  expect((await screen.findByLabelText('Original sound')).getAttribute('src')).toBe('blob:audio');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Remove noise' }).disabled).toBe(false);
  cleanup();
  find.mockResolvedValueOnce(item('video'));
  const { container } = open('clip');
  await vi.waitFor(() => expect(container.querySelector('video')?.getAttribute('src')).toBe('blob:video'));
  cleanup();
  find.mockResolvedValueOnce(undefined);
  open('gone');
  expect(await screen.findByText(/not in this browser/)).toBeTruthy();
  cleanup();
  find.mockRejectedValueOnce(new Error('Storage unavailable'));
  open('blocked');
  expect(await screen.findByText(/Could not read this file/)).toBeTruthy();
});

it('asks for a recording or a video', () => {
  render(<CleanSound query={new URLSearchParams()}/>);
  expect(screen.getByText('Add a recording')).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Remove noise' }).disabled).toBe(true);
  fireEvent.click(screen.getByText('Video'));
  expect(screen.getByText('Add a video')).toBeTruthy();
});
