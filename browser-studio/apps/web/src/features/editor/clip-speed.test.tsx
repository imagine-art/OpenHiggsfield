// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { addClip, creations, edits, lengthOf, newEdit } from '@openhiggsfield/studio-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Editor from './linked-edit.tsx';

beforeEach(() => {
  edits.ready.set(true); creations.ready.set(true);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test('changes the speed, moves the next clip, shows a badge and undoes in one step', async () => {
  const clip = { kind: 'video' as const, assetId: '', full: 6, length: 6 };
  const e = addClip(addClip(newEdit(), { ...clip, name: 'Run' }), { ...clip, name: 'Jump' });
  await edits.save(e);
  render(<Editor path={[e.id]} query={new URLSearchParams()} />);
  const now = () => edits.find(e.id)!;
  fireEvent.click(await screen.findByRole('button', { name: 'Run' }));
  fireEvent.change(screen.getByLabelText('Speed'), { target: { value: '2' } });
  expect(now().clips.map(c => [c.start, c.length, c.speed])).toEqual([[0, 3, 2], [3, 6, undefined]]);
  expect(screen.getByText('2×')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Undo'));
  expect(lengthOf(now())).toBe(12); expect(screen.queryByText('2×')).toBeNull();
});
