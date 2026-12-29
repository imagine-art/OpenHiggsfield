import { expect, it } from 'vitest';
import { LOCAL_MODELS, wan } from '@openhiggsfield/providers';
import { acceptsStill, buildJoin, frameSize, samplePosition } from './continuation.ts';

it('offers only models able to take the final picture without another required file', () => {
  const models = LOCAL_MODELS.filter(acceptsStill);
  expect(models.some((m) => m.id === 'video')).toBe(true);
  expect(models.some((m) => m.id === 'lip-sync' || m.id === 'swap' || m.id === 'effects')).toBe(false);
  expect(acceptsStill(wan)).toBe(true);
});

it('samples within the end of the source and limits the dimensions before capture', () => {
  expect(samplePosition(2,0)).toBeCloseTo(1.999);
  expect(samplePosition(2,.25)).toBeCloseTo(1.75);
  expect(samplePosition(.1,.25)).toBe(0);
  expect(() => samplePosition(Infinity, 0)).toThrow();
  expect(() => samplePosition(3, -2)).toThrow();
  expect(frameSize(7680,4320)).toEqual({width:1600,height:900});
  expect(frameSize(360,640)).toEqual({width:360,height:640});
  expect(() => frameSize(0,456)).toThrow();
});

it('places two unmodified sources on a new timeline with an adjustable cut', () => {
  const source = { assetId: 'first', name:'A', full:8 };
  const tail = { assetId:'next', name:'B', full:3 };
  const edit = buildJoin(source,tail,.5,'9:16');
  expect(edit.aspect).toBe('9:16');
  expect(edit.clips.map((clip) => [clip.assetId,clip.start,clip.full,clip.length])).toEqual([['first',0,8,7.5],['next',7.5,3,3]]);
  expect(() => buildJoin(source,tail,8,'9:16')).toThrow();
  expect(source.full).toBe(8);
});
