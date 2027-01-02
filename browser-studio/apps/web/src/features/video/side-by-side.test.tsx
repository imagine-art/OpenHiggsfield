// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { creations } from '@openhiggsfield/studio-core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as media from '../../kit/media.ts';
import { SideBySide } from './side-by-side.tsx';

const sideBySide = vi.hoisted(() => vi.fn());
vi.mock('@openhiggsfield/on-device', () => ({ sideBySide }));
vi.mock('../../kit/duration.ts', () => ({ lengthOfMedia: async () => 5 }));
beforeEach(() => {
  creations.ready.set(true); sideBySide.mockReset();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
  vi.spyOn(media, 'fromCreation').mockImplementation(async id => id === 'gone' ? undefined : { blob: new Blob([id!], { type: 'video/mp4' }), url: 'blob:' + id, name: id + '.mp4', kind: 'video' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const open = (query: string) => render(<SideBySide query={new URLSearchParams(query)}/>);
const row = (n: number) => within(screen.getByRole('group', { name: 'Clip ' + n }));

it('opens linked clips with their names and sends the order, starts, names and sound', async () => {
  sideBySide.mockResolvedValue({ blob: new Blob(['movie'], { type: 'video/mp4' }), width: 1920, height: 538, seconds: 4.5 });
  open('use=a,b&names=Kling|Veo');
  await screen.findByRole('group', { name: 'Clip 2' });
  fireEvent.change(row(2).getByLabelText('Start at (s)'), { target: { value: '0.5' } });
  fireEvent.click(row(2).getByLabelText('Move clip 2 earlier'));
  const sound = screen.getByLabelText('Sound') as HTMLSelectElement;
  fireEvent.change(sound, { target: { value: within(sound).getByRole<HTMLOptionElement>('option', { name: '2 · Kling' }).value } });
  fireEvent.change(screen.getByLabelText('When a clip ends first'), { target: { value: 'stop' } });
  fireEvent.click(screen.getByRole('tab', { name: 'Column' }));
  fireEvent.click(screen.getByText('Make video'));
  expect(await screen.findByText('1920 × 538 · 4.5 s')).toBeTruthy();
  const [clips, settings] = sideBySide.mock.calls[0]!;
  expect(clips.map((c: { name: string; from: number }) => [c.name, c.from])).toEqual([['Veo', .5], ['Kling', 0]]);
  expect(settings).toEqual({ layout: 'column', fill: false, end: 'stop', sound: 1 });
  expect(creations.items.get()[0]).toMatchObject({ kind: 'video', prompt: 'Side by side · Veo · Kling' });
  fireEvent.click(row(1).getByLabelText('Remove clip 1'));
  expect(screen.queryByText('1920 × 538 · 4.5 s')).toBeNull();
  expect((screen.getByText('Make video') as HTMLButtonElement).disabled).toBe(true);
});
it('says when a linked clip is missing and does not give its name to another', async () => {
  open('use=gone,b&names=Kling|Veo');
  await screen.findByRole('group', { name: 'Clip 1' });
  expect((row(1).getByLabelText('Name on the picture') as HTMLInputElement).value).toBe('b');
  expect(screen.getByRole('alert').textContent).toMatch(/not in this browser/);
});
