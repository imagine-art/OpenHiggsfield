import { expect, it } from 'vitest';
import { newProject, newShot } from '@openhiggsfield/studio-core';
import { cameraPose, filmTimeline } from './playback.ts';

it('uses the film order, source files, aspect and durations for the movie', () => {
  const one = newShot({ imageId: 'first', move: 'dolly-in', durationSec: 2 });
  const two = newShot({ durationSec: 3, videoId: 'movie', imageId: 'backup' });
  const project = newProject({ aspect: '21:9', shots: [one, two, newShot({ guideId: 'stage' })] });
  const result = filmTimeline(project);
  expect(result.aspect).toBe('21:9');
  expect(result.clips.map(c => [c.start, c.assetId, c.kind])).toEqual([
    [0, 'first', 'image'], [2, 'movie', 'video'], [5, 'stage', 'image'],
  ]);
  expect(cameraPose(one, .9)).not.toEqual(cameraPose(one, .1));
  expect(() => filmTimeline({ ...project, shots: [one, newShot(), two] })).toThrow(/shot 2/);
});
