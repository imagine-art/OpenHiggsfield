// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { addClip, creations, edits, keep, newEdit } from '@openhiggsfield/studio-core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Editor from './linked-edit.tsx';

const RATE = 22050;
/** Short drum hits at 120 BPM from a quarter of a second. */
const drums = new Float32Array(20 * RATE);
for (let t = .25, seed = 5; t < 20; t += .5) for (let i = 0; i < 2000 && Math.round(t * RATE) + i < drums.length; i++)
  drums[Math.round(t * RATE) + i] = Math.exp(-i / 300) * (((seed = (seed * 16807) % 2147483647) / 2147483647) - .5);
let samples: Float32Array;
beforeEach(() => {
  edits.ready.set(true); creations.ready.set(true); samples = drums;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('OfflineAudioContext', class {
    decodeAudioData = async () => ({ numberOfChannels: 1, sampleRate: RATE, getChannelData: () => samples });
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function open(music = true) {
  let e = [2.1, 2.1, 2.1].reduce((e, length, i) => addClip(e, { name: 'Still ' + i, kind: 'image', assetId: '', full: 60, length }), newEdit());
  if (music) e = addClip(e, { name: 'Music', kind: 'audio', assetId: await keep(new Blob(['music'])), full: 20, length: 20 });
  await edits.save(e);
  render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  await screen.findByRole('group', { name: 'Picture track' });
  return e;
}
const panel = () => within(screen.getByRole('region', { name: 'Cut on the beat' }));
const ends = (id: string) => edits.find(id)!.clips.map(c => c.start + c.length);

test('is offered only when there is music', async () => {
  await open(false);
  expect(screen.queryByRole('region', { name: 'Cut on the beat' })).toBeNull();
});
test('shows the new cuts, moves them and undoes in one step', async () => {
  const e = await open();
  fireEvent.click(panel().getByText('Find the beat'));
  expect(await panel().findByText(/Steady beat at 120 BPM/)).toBeTruthy();
  fireEvent.change(panel().getByLabelText('First beat (s)'), { target: { value: '0.25' } });
  fireEvent.click(panel().getByRole('tab', { name: '1 beat' }));
  expect(screen.getByRole('img', { name: 'Beats, with 3 of 3 cuts on one' })).toBeTruthy();
  expect(panel().getAllByText(/^beat \d+$/).map(x => x.textContent)).toEqual(['beat 5', 'beat 9', 'beat 13']);
  fireEvent.click(panel().getByText('Move 3 cuts onto the beat'));
  expect(ends(e.id)).toEqual([2.25, 4.25, 6.25]);
  expect(screen.queryByRole('img', { name: /^Beats/ })).toBeNull();
  fireEvent.click(screen.getByLabelText('Undo'));
  expect(edits.find(e.id)!.clips).toEqual(e.clips);
});
test('explains a wrong tempo and music without a beat', async () => {
  await open();
  fireEvent.click(panel().getByText('Find the beat'));
  fireEvent.change(await panel().findByLabelText('Tempo (BPM)'), { target: { value: '' } });
  expect(panel().getByRole('alert').textContent).toMatch(/tempo between 20 and 400/);
  fireEvent.click(panel().getByText('Cancel'));
  samples = new Float32Array(20 * RATE);
  fireEvent.click(panel().getByText('Find the beat'));
  expect(await panel().findByText(/No beat was found/)).toBeTruthy();
});
