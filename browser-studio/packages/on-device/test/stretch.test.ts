import { expect, it } from 'vitest';
import { stretch } from '../src/stretch.ts';

const rate = 16000;
const tone = (hz: number, seconds: number) => Float32Array.from({ length: seconds * rate }, (_, i) => 0.5 * Math.sin(2 * Math.PI * hz * i / rate));
/** Rising zero crossings per second, and the loudness, away from the edges. */
function hear(samples: Float32Array) {
  const middle = samples.subarray(1600, samples.length - 1600); let crossings = 0, power = 0;
  for (let i = 1; i < middle.length; i++) { if (middle[i - 1]! < 0 && middle[i]! >= 0) crossings++; power += middle[i]! ** 2; }
  return { hz: crossings * rate / middle.length, level: Math.sqrt(2 * power / middle.length) };
}

it.each([0.25, 0.5, 0.75, 1.5, 2, 4])('keeps pitch and level at %s times the speed', async speed => {
  const length = Math.round(4 * rate / speed);
  const [left, right] = await stretch([tone(220, 4), tone(330, 4)], rate, speed, length);
  expect(left).toHaveLength(length);
  expect(Math.abs(hear(left!).hz - 220)).toBeLessThan(4); expect(Math.abs(hear(right!).hz - 330)).toBeLessThan(5);
  expect(hear(left!).level).toBeGreaterThan(0.4); expect(hear(left!).level).toBeLessThan(0.55);
});

it('puts a sound at the matching time and starts without a fade', async () => {
  const samples = tone(440, 4); samples.fill(0, rate, 2 * rate);
  const [out] = await stretch([samples], rate, 2, 2 * rate);
  const loud = (from: number) => Math.max(...out!.subarray(from * rate, (from + .05) * rate).map(Math.abs));
  expect(loud(0)).toBeGreaterThan(.4); expect(loud(.4)).toBeGreaterThan(.4);
  expect(loud(.6)).toBeLessThan(.02); expect(loud(.9)).toBeLessThan(.02); expect(loud(1.1)).toBeGreaterThan(.4);
});

it('stops when asked', async () => {
  const control = new AbortController(); control.abort();
  await expect(stretch([tone(220, 1)], rate, 2, rate / 2, control.signal)).rejects.toThrow();
});
