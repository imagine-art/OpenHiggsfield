import { describe, expect, it } from 'vitest';
import { beatCuts, findBeat, mono, onsets } from './beats.ts';

/** A small drum loop over a held chord, with hi-hats between the beats. */
function song(bpm: number, first: number, seconds: number, rate = 22050, seed = 7) {
  const out = new Float32Array(Math.round(seconds * rate));
  let noise = seed;
  const random = () => (noise = (noise * 16807) % 2147483647) / 2147483647 - .5;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, swell = .5 + .5 * Math.sin(t * .4);
    out[i] = .08 * swell * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 277 * t) + Math.sin(2 * Math.PI * 330 * t)) + .01 * random();
  }
  const period = 60 / bpm;
  const hit = (start: number, length: number, make: (t: number) => number) => {
    const from = Math.round(start * rate);
    for (let i = 0; i < length * rate && from + i < out.length; i++) if (from + i >= 0) out[from + i]! += make(i / rate);
  };
  for (let n = 0, t = first; t < seconds; t += period, n++) {
    hit(t, .25, s => .9 * Math.exp(-s * 18) * Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-s * 30)) * s));
    if (n % 2) hit(t, .08, () => .25 * random());
    hit(t + period / 2, .04, s => .2 * Math.exp(-s * 80) * random());
  }
  return { samples: out, rate };
}
const detect = (bpm: number, first: number, seconds = 30) => {
  const { samples, rate } = song(bpm, first, seconds);
  return findBeat(onsets(mono([samples, samples], rate), rate));
};

/** True when the track is reported as having no beat or an uncertain one. */
const unsure = (samples: Float32Array) => {
  try { return !findBeat(onsets(samples, 22050)).steady; }
  catch (error) { return /No beat/.test((error as Error).message); }
};

describe('finding the beat', () => {
  it.each([[120, .3], [87.5, .12], [140, .05], [100, .55]])('hears %s BPM starting at %s s', (bpm, first) => {
    const beat = detect(bpm, first);
    expect(Math.abs(beat.bpm - bpm)).toBeLessThan(.5);
    const period = 60 / bpm;
    const off = Math.abs(((beat.first - first) % period + period * 1.5) % period - period / 2);
    expect(off).toBeLessThan(.02);
    expect(beat.steady).toBe(true);
  });
  it('refuses silence and very short tracks', () => {
    expect(() => findBeat(onsets(new Float32Array(22050 * 6), 22050))).toThrow(/No beat/);
    expect(() => findBeat(onsets(new Float32Array(22050), 22050))).toThrow(/four seconds/);
  });
  it('finds no beat in hiss or a held chord', () => {
    let seed = 3;
    const noise = Float32Array.from({ length: 22050 * 12 }, (_, i) => (((seed = (seed * 16807) % 2147483647) / 2147483647) - .5) * (.3 + .3 * Math.sin(i / 9000)));
    expect(unsure(noise)).toBe(true);
    for (const speed of [.5, 1, 1.5]) {
      const pad = Float32Array.from({ length: 22050 * 12 }, (_, i) => {
        const t = i / 22050;
        return .1 * (1.2 + Math.sin(t * speed)) * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 275 * t) + Math.sin(2 * Math.PI * 330 * t));
      });
      expect(unsure(pad)).toBe(true);
    }
  });
  it('calls a pulse buried in hiss uncertain', () => {
    let seed = 9;
    const { samples } = song(120, .2, 12);
    const mixed = samples.map(x => .05 * x + .6 * (((seed = (seed * 16807) % 2147483647) / 2147483647) - .5));
    const beat = findBeat(onsets(mixed, 22050));
    expect(beat.strength).toBeLessThan(detect(120, .2, 12).strength);
  });
  it('mixes channels and stops listening after the chosen length', () => {
    const left = Float32Array.of(1, 1, 1, 1), right = Float32Array.of(0, 0, 0, 0);
    expect([...mono([left, right], 2, 1.5)]).toEqual([.5, .5, .5]);
  });
});

describe('cutting on the beat', () => {
  it('moves each cut to the nearest group of beats and keeps the total close', () => {
    const plan = beatCuts([3, 3, 4, 2], { bpm: 120, first: .25 }, 2, 0);
    expect(plan.spacing).toBe(1);
    expect(plan.cuts).toEqual([3.25, 6.25, 10.25, 12.25]);
    expect(plan.seconds).toEqual([3.25, 3, 4, 2]);
    expect(plan.beats).toEqual([7, 13, 21, 25]);
  });
  it('measures beats from where the soundtrack starts and counts cuts before it', () => {
    const plan = beatCuts([1.8, 2], { bpm: 60, first: 0 }, 1, 5.5);
    expect(plan.cuts).toEqual([1.5, 3.5]);
    expect(plan.beats).toEqual([-3, -1]);
  });
  it('keeps every shot between one and twelve seconds', () => {
    const fast = beatCuts([1, 1, 1], { bpm: 150, first: 0 }, 1);
    expect(fast.seconds.every(s => s >= 1)).toBe(true);
    const slow = beatCuts([12, 12], { bpm: 30, first: 0 }, 4, 0, 1, 12.5);
    expect(slow.seconds).toEqual([8, 8]);
    const odd = beatCuts([5, 7, 1, 9, 2], { bpm: 133.7, first: .41 }, 4, 1.3);
    expect(odd.seconds.every(s => s >= 1 && s <= 12)).toBe(true);
    expect(odd.cuts.at(-1)).toBeCloseTo(odd.seconds.reduce((a, b) => a + b, 0), 6);
    for (const cut of odd.cuts) expect(Math.abs(((cut - 1.71) / (60 / 133.7 * 4)) % 1 - .5)).toBeGreaterThan(.49);
  });
  it('explains settings that cannot fit', () => {
    expect(() => beatCuts([3], { bpm: 40, first: 0 }, 8)).toThrow(/fewer beats/);
    expect(() => beatCuts([], { bpm: 120, first: 0 }, 1)).toThrow(/Add a frame/);
    expect(() => beatCuts([3], { bpm: 0, first: 0 }, 1)).toThrow(/tempo/);
  });
});
