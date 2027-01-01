// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { addClip, creations, edits, keep, lengthOf, newEdit } from '@openhiggsfield/studio-core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Editor from './linked-edit.tsx';

const rate = 16000;
let volumes: number[];
beforeEach(() => {
  edits.ready.set(true); creations.ready.set(true); volumes = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // One second of voice, two of silence, one of voice, one of silence, one of voice.
  const samples = Float32Array.from({ length: 6 * rate }, (_, i) => [1, 3].some(s => i >= s * rate && i < (s === 1 ? 3 : 5) * rate) && !(i >= 3 * rate && i < 4 * rate) ? 0 : 0.4 * Math.sin(i / 8));
  vi.stubGlobal('OfflineAudioContext', class {
    decodeAudioData = async () => ({ duration: 6 });
    createBufferSource = () => ({ start() {}, connect: () => ({ connect() {} }) });
    createGain = () => ({ gain: { setValueAtTime: (v: number) => { volumes.push(v); } } });
    startRendering = async () => ({ getChannelData: () => samples, sampleRate: rate });
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function open(title = false) {
  const sound = async (name: string) => ({ name, kind: 'audio' as const, assetId: await keep(new Blob([name])), full: 6, length: 6 });
  let e = addClip(newEdit(), { name: 'Still', kind: 'image', assetId: '', full: 60, length: 6 });
  e = addClip(addClip(e, await sound('Voice')), await sound('Music'));
  if (title) e.titles = [{ id: 'title', text: 'Chapter', start: 1.5, length: 1 }];
  await edits.save(e);
  render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  return e;
}
const panel = () => within(screen.getByRole('region', { name: 'Pauses' }));
const now = (id: string) => edits.find(id)!;

test('finds pauses, removes them from voice and picture, keeps music whole and undoes in one step', async () => {
  const e = await open();
  fireEvent.click(await screen.findByLabelText('Music'));
  fireEvent.click(panel().getByText('Find pauses'));
  expect(await panel().findByText('Remove 2 pauses')).toBeTruthy();
  expect(volumes).toEqual([1]);
  expect(within(screen.getByRole('group', { name: 'Pause track' })).getAllByRole('button')).toHaveLength(2);
  fireEvent.click(panel().getByText('Remove 2 pauses'));
  const after = now(e.id);
  expect(lengthOf(after)).toBeGreaterThan(3.5); expect(lengthOf(after)).toBeLessThan(3.8);
  expect(after.clips).toHaveLength(1);
  expect(after.sounds.filter(s => s.name === 'Voice')).toHaveLength(3);
  expect(after.sounds.filter(s => s.name === 'Music').map(s => s.length)).toEqual([lengthOf(after)]);
  expect(screen.queryByRole('group', { name: 'Pause track' })).toBeNull();
  fireEvent.click(screen.getByLabelText('Undo'));
  expect(now(e.id).clips).toEqual(e.clips); expect(now(e.id).sounds).toEqual(e.sounds);
});
test('a mark on the timeline and the list hold the same choice', async () => {
  const e = await open();
  fireEvent.click(panel().getByText('Find pauses'));
  await panel().findByText('Remove 2 pauses');
  const marks = within(screen.getByRole('group', { name: 'Pause track' })).getAllByRole('button');
  fireEvent.click(marks[0]!);
  expect(marks[0]!.getAttribute('aria-pressed')).toBe('false');
  expect((panel().getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(false);
  fireEvent.change(panel().getByLabelText('Keep on each side'), { target: { value: '0.3' } });
  fireEvent.click(panel().getByText('Remove 1 pause'));
  expect(lengthOf(now(e.id))).toBeCloseTo(6 - 0.4, 1);
});
test('leaves a pause under a title alone unless it is ticked', async () => {
  await open(true);
  fireEvent.click(panel().getByText('Find pauses'));
  expect(await panel().findByText('Remove 1 pause')).toBeTruthy();
  expect(panel().getByText(/a title is on screen/)).toBeTruthy();
});
test('forgets the pauses when the timing changes', async () => {
  await open();
  fireEvent.click(panel().getByText('Find pauses'));
  await panel().findByText('Remove 2 pauses');
  fireEvent.click(screen.getByLabelText('Cut here (S)'));
  fireEvent.click(within(screen.getByLabelText('Shot audio')).getAllByRole('button')[0]!);
  fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '0.5' } });
  expect(panel().getByText('Find pauses')).toBeTruthy();
});
test('an edit without sound does not offer it', async () => {
  const e = addClip(newEdit(), { name: 'Still', kind: 'image', assetId: '', full: 60, length: 6 });
  await edits.save(e); render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  await screen.findByRole('region', { name: 'Captions' });
  expect(screen.queryByRole('region', { name: 'Pauses' })).toBeNull();
});
test('listens to the only sound, even one linked to the whole picture track', async () => {
  let e = addClip(newEdit(), { name: 'Still', kind: 'image', assetId: '', full: 60, length: 6 });
  e = addClip(e, { name: 'Soundtrack', kind: 'audio', assetId: await keep(new Blob(['Soundtrack'])), full: 6, length: 6 });
  e.sounds[0]!.follow = { delay: 0 };
  await edits.save(e); render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  fireEvent.click(await screen.findByText('Find pauses'));
  expect(await panel().findByText('Remove 2 pauses')).toBeTruthy();
});
test('still listens after the box for the remaining sound was cleared', async () => {
  await open();
  // Clear the voice, then delete the music so there is no box left to tick.
  fireEvent.click(await screen.findByLabelText('Voice'));
  fireEvent.click(within(screen.getByLabelText('Shot audio')).getAllByRole('button')[1]!);
  fireEvent.click(screen.getByLabelText('Delete'));
  expect(panel().queryByRole('checkbox')).toBeNull();
  fireEvent.click(panel().getByText('Find pauses'));
  expect(await panel().findByText('Remove 2 pauses')).toBeTruthy();
});
