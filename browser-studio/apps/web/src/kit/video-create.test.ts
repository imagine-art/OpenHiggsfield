import { expect, it } from 'vitest';
import type { ModelSpec } from '@openhiggsfield/contracts';
import { LOCAL_MODELS, wan } from '@openhiggsfield/providers';
import snapshot from '../data/models.json';
import { makesVideo } from './video-create.ts';

const videoModels = [...LOCAL_MODELS, ...(snapshot.models as unknown as ModelSpec[])]
  .filter(m => m.output === 'video');

it('excludes models that need a clip or soundtrack from a picture or text brief', () => {
  const blocked = videoModels.filter(m => m.slots.audio?.required || m.slots.video?.required);
  expect(blocked.some(m => m.id === 'lip-sync')).toBe(true);
  expect(blocked.some(m => m.provider !== 'comfyui' && m.slots.audio?.required)).toBe(true);
  expect(blocked.some(m => m.slots.video?.required)).toBe(true);
  expect(blocked.filter(makesVideo)).toEqual([]);
});

it('keeps local Wan, optional soundtrack choices and start-frame animation available', () => {
  expect(makesVideo(wan)).toBe(true);
  const offered = videoModels.filter(makesVideo);
  expect(offered.some(m => m.slots.audio && !m.slots.audio.required)).toBe(true);
  expect(offered.some(m => m.slots.start?.required)).toBe(true);
});

it('reserves upscale and image workflows even when a provider omits the required flags', () => {
  expect(makesVideo({ ...wan, id:'upscale-video' })).toBe(false);
  expect(makesVideo({ ...wan, output:'image' })).toBe(false);
});
