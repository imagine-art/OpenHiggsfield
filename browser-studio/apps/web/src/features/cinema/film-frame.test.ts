import { expect, it } from 'vitest';
import { cropFrame, shapes } from './film-frame.ts';

it('frames a 16:9 picture in widescreen and keeps the chosen horizon', () => {
  const frame = { shape: '21:9' as const, grade: 0, position: 100 };
  const { width, height, crop } = cropFrame(1280, 720, frame, 4096);
  expect(width / height).toBe(21 / 9);
  expect(crop.y + crop.height).toBeCloseTo(720);
  expect(crop.width).toBeCloseTo(1280);
  expect(cropFrame(1280, 720, { ...frame, position: 0 }, 4096).crop.y).toBe(0);
});
it('uses the same source crop for previews and exports of each shape', () => {
  for (const shape of shapes) {
    const frame = { shape, grade: 85, position: 32 };
    const small = cropFrame(8000, 6000, frame, 720);
    const large = cropFrame(8000, 6000, frame, 4096);
    expect(small.crop).toEqual(large.crop);
    expect(large.width / large.height).toBeCloseTo(small.width / small.height);
    expect(Math.max(large.width, large.height)).toBeLessThanOrEqual(4096);
  }
});
