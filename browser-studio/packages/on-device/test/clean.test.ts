import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanSound, CLEAN_STRENGTHS, type CleanStrength } from '../src/clean.ts';

const RATE = 24000;
// A real 16-bit mono recording made with the studio, with gaps between its words.
const speech = (() => {
  const file = readFileSync(new URL('../../../docs/local-runs/dialogue.wav', import.meta.url));
  const at = file.indexOf('data') + 8;
  return Float32Array.from({ length: (file.length - at) >> 1 }, (_, i) => file.readInt16LE(at + i * 2) / 32768);
})();
function hiss(length: number, level: number, seed = 1) {
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Float32Array.from({ length }, () => level * Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()));
}
const hum = (length: number, level: number) => Float32Array.from({ length }, (_, i) =>
  level * (Math.sin(2 * Math.PI * 50 * i / RATE) + .5 * Math.sin(2 * Math.PI * 150 * i / RATE)));
const add = (...parts: Float32Array[]) => parts[0]!.map((_, i) => parts.reduce((sum, part) => sum + part[i]!, 0));
const db = (data: Float32Array) => 10 * Math.log10(data.reduce((sum, v) => sum + v * v, 0) / data.length);
/** How far the speech stands above everything that is not the speech. */
const clarity = (data: Float32Array) => db(speech) - db(data.map((v, i) => v - speech[i]!));
const clean = async (data: Float32Array, strength: CleanStrength = 'standard') => (await cleanSound([data], RATE, strength)).channels[0]!;

describe('cleaning a recording', () => {
  it.each([['hiss', hiss(speech.length, .01), 4], ['mains hum', hum(speech.length, .02), 10]] as const)('lowers %s and keeps the words', async (_, noise, gain) => {
    const noisy = add(speech, noise);
    const { channels: [after], before, after: left } = await cleanSound([noisy], RATE, 'standard');
    expect(after).toHaveLength(speech.length);
    expect(clarity(after!)).toBeGreaterThan(clarity(noisy) + gain);
    expect(before! - left!).toBeGreaterThan(15);
    expect(Math.abs(db(after!) - db(speech))).toBeLessThan(.5);
  });
  it('cuts steady noise by the amount each strength promises', async () => {
    const noise = hiss(RATE * 5, .01);
    for (const [strength, { most }] of Object.entries(CLEAN_STRENGTHS)) {
      const cut = db(noise) - db(await clean(noise, strength as CleanStrength));
      expect(cut).toBeGreaterThan(most - 1.5);
      expect(cut).toBeLessThanOrEqual(most + .1);
    }
  });
  it('leaves a clean recording and silence alone', async () => {
    expect(clarity(await clean(speech, 'strong'))).toBeGreaterThan(35);
    const silent = await cleanSound([new Float32Array(RATE)], RATE, 'strong');
    expect(silent.before).toBeNull();
    expect(silent.channels[0]!.every(value => value === 0)).toBe(true);
  });
  it('follows noise that grows during the recording', async () => {
    const noise = hiss(RATE * 24, .004).map((value, i) => value * (1 + 4 * i / RATE / 24));
    const after = await clean(noise);
    for (const at of [3, 12, 20]) {
      const part = [at * RATE, (at + 2) * RATE] as const;
      expect(db(noise.slice(...part)) - db(after.slice(...part))).toBeGreaterThan(14);
    }
  });
  it('keeps each voice on its own side', async () => {
    const quiet = speech.map(value => value * .25);
    const { channels: [left, right] } = await cleanSound([add(speech, hiss(speech.length, .01)), add(quiet, hiss(speech.length, .0025, 5))], RATE, 'standard');
    expect(db(left!) - db(right!)).toBeCloseTo(20 * Math.log10(4), 0);
  });
  it('handles a recording shorter than one analysis window', async () => {
    for (const length of [1, 200, 3000]) expect(await clean(hiss(length, .01))).toHaveLength(length);
  });
  it('stops when asked', async () => {
    const stop = new AbortController();
    const job = cleanSound([hiss(RATE * 60, .01)], RATE, 'standard', stop.signal, () => stop.abort());
    await expect(job).rejects.toThrow(/abort/i);
  });
});
