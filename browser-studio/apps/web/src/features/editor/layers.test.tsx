// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { addClip, addLayer, creations, edits, keep, newEdit } from '@openhiggsfield/studio-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Editor from './linked-edit.tsx';

beforeEach(() => {
  edits.ready.set(true); creations.ready.set(true);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test('moves, shapes, cuts, deletes and restores a layer', async () => {
  const assetId = await keep(new Blob(['x']));
  const e = addLayer(addClip(newEdit(), { name: 'Film', kind: 'image', assetId, full: 60, length: 8 }), { name: 'Logo', kind: 'image', assetId, full: 60, ratio: 2 }, 0);
  await edits.save(e);
  render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  const now = () => edits.find(e.id)!.layers!;
  fireEvent.click(await screen.findByRole('button', { name: 'Logo' }));
  const box = screen.getByRole('button', { name: 'Move Logo' });
  const { x, width } = now()[0]!.place;
  fireEvent.keyDown(box, { key: 'ArrowLeft' });
  fireEvent.keyDown(box, { key: 'ArrowLeft', shiftKey: true });
  fireEvent.keyDown(box, { key: '+' });
  expect(now()[0]!.place).toMatchObject({ x: x - 6, width: width + 1 });
  // The arrow keys moved the layer, not the playhead.
  expect(screen.getByRole('slider', { name: 'Playhead' }).getAttribute('aria-valuenow')).toBe('0');
  fireEvent.click(screen.getByRole('tab', { name: 'Circle' }));
  fireEvent.change(screen.getByLabelText('Fade in and out'), { target: { value: '1' } });
  expect(now()[0]).toMatchObject({ fadeIn: 1, fadeOut: 1, place: { shape: 'circle', width: (width + 1) / 2 } });
  fireEvent.click(screen.getByLabelText('Delete'));
  expect(now()).toHaveLength(0);
  fireEvent.click(screen.getByLabelText('Undo'));
  expect(now()).toHaveLength(1);
});
