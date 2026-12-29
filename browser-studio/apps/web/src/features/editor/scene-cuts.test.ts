// @vitest-environment jsdom
import { addClip, lengthOf, newEdit, setTransition } from '@openhiggsfield/studio-core';
import { expect, test } from 'vitest';
import { readPosition, rememberPosition } from './position.ts';
import { splitScenes } from './scene-cuts.tsx';

const file = { name: 'clip', kind: 'video' as const, assetId: 'video', length: 4, full: 8 };
test('several cuts keep source offsets, clip volumes, transition and original duration', () => {
  const edit = setTransition(addClip(addClip(newEdit(), file), file), 0, 'fade', .5);
  const source = edit.clips[0]!;
  source.from = 1;
  source.volume = .65;
  const split = splitScenes(edit, source, [1.25, 3]);
  expect(lengthOf(split)).toBe(lengthOf(edit));
  expect(split.clips.map(c => c.from)).toEqual([1, 2.25, 4, 0]);
  expect(split.clips.map(c => c.volume)).toEqual([.65, .65, .65, 1]);
  expect(split.clips.map(c => c.transition?.kind)).toEqual([undefined, undefined, 'fade', undefined]);
  expect(edit.clips).toHaveLength(2);
});
test('per-project playhead and selection restore within the surviving clip bounds', () => {
  const edit = addClip(newEdit(), file);
  const view = {time: 2.34, zoom: 88, chosen: edit.clips[0]!.id, moments: false, original: false, scroll: 120};
  rememberPosition(edit.id, view);
  expect(readPosition(edit, new URLSearchParams())).toMatchObject(view);
  expect(readPosition(newEdit(), new URLSearchParams()).time).toBe(0);
  expect(readPosition({...edit, clips: []}, new URLSearchParams())).toMatchObject({time: 0, chosen: undefined});
});
