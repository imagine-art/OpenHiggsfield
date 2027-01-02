import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { addClip, beatSources, beatTimes, captionsLost, changeClip, lengthOf, moveOntoBeat, newEdit, newMoment, planBeatCuts, renderedMoment, setTransition, type Edit } from '../src/index.ts';

/** Shots of the given lengths, each cut from `full` seconds of footage, over 20 s of music. */
function film(lengths: number[], full = 10) {
  let e = lengths.reduce((e, length, i) => addClip(e, { assetId: 'v' + i, kind: 'video', name: 'v' + i, length, full }), newEdit());
  e = addClip(e, { assetId: 'music', kind: 'audio', name: 'music', length: 20, full: 20 });
  return { e, music: e.sounds[0]! };
}
const grid = (bpm = 120, first = 0.25, every = 1) => ({ bpm, first, every });
const ends = (e: Edit) => e.clips.map(c => Math.round((c.start + c.length) * 1000) / 1000);

describe('planning', () => {
  it('moves each cut to the nearest beat and keeps later cuts near their old times', () => {
    const { e, music } = film([2.1, 2.1, 2.1, 2.1]);
    const cuts = planBeatCuts(e, music, grid());
    expect(cuts.map(c => [c.after, c.beat])).toEqual([[2.25, 5], [4.25, 9], [6.25, 13], [8.25, 17]]);
    expect(ends(moveOntoBeat(e, music, cuts))).toEqual([2.25, 4.25, 6.25, 8.25]);
  });
  it('counts groups of beats from the first one', () => {
    const { e, music } = film([2.1, 2.1, 2.1]);
    expect(planBeatCuts(e, music, grid(120, 0.25, 4)).map(c => c.beat)).toEqual([5, 9, 13]);
  });
  it('takes an earlier beat when the footage runs out, and says so when there is none', () => {
    const { e, music } = film([2.1, 2.1], 2.1);
    expect(planBeatCuts(e, music, grid()).map(c => c.after)).toEqual([1.75, 3.75]);
    const short = film([0.3, 2], 0.3);
    const [one] = planBeatCuts(short.e, short.music, grid(120, 0.45));
    expect(one).toMatchObject({ length: 0.3, off: 'footage' });
  });
  it('follows the music when it is moved or trimmed', () => {
    const { e, music } = film([2.1]);
    const later = changeClip(e, music.id, { start: 0.1, from: 3.3 });
    expect(beatTimes(later.sounds[0]!, grid())[0]!.time).toBeCloseTo(0.55);
    expect(planBeatCuts(later, later.sounds[0]!, grid())[0]!.after).toBeCloseTo(2.05);
  });
  it('leaves cuts before and after the music alone', () => {
    const { e, music } = film([1.1, 2.1, 2.1]);
    const late = changeClip(e, music.id, { start: 2, length: 2 });
    const cuts = planBeatCuts(late, late.sounds[0]!, grid());
    expect(cuts.map(c => c.off)).toEqual(['music', undefined, 'music']);
    expect([cuts[0]!.after, cuts[1]!.after, cuts[2]!.after]).toEqual([1.1, 3.25, 5.3]);
  });
  it('puts the middle of a transition on the beat and keeps its length', () => {
    const { e, music } = film([2.1, 2.1]);
    const faded = setTransition(e, 0, 'fade', 1);
    const after = moveOntoBeat(faded, music, planBeatCuts(faded, music, grid()));
    expect(after.clips[0]!.transition!.length).toBe(1);
    expect(after.clips[1]!.start + 0.5).toBeCloseTo(1.75);
  });
  it('keeps shots under a rendered section as they are', () => {
    const { e, music } = film([2.1, 2.1, 2.1]);
    e.moments = [renderedMoment(2.5, 1, { assetId: 'r', label: 'r', full: 1, from: 0 })];
    const cuts = planBeatCuts(e, music, grid());
    expect(cuts.map(c => c.off)).toEqual([undefined, 'rendered', undefined]);
    const after = moveOntoBeat(e, music, cuts);
    expect(after.moments![0]!.start - after.clips[1]!.start).toBeCloseTo(0.4);
    expect(after.clips[1]!.length).toBe(2.1);
  });
  it('refuses a tempo that is not one', () => {
    const { e, music } = film([2]);
    expect(() => planBeatCuts(e, music, grid(0))).toThrow('tempo');
    expect(() => planBeatCuts(e, music, grid(120, NaN))).toThrow('tempo');
  });
});

describe('the rest of the timeline', () => {
  const run = (e: Edit, g = grid()) => moveOntoBeat(e, e.sounds[0]!, planBeatCuts(e, e.sounds[0]!, g));
  it('moves titles, captions, Moments and short sounds with their shot', () => {
    const { e } = film([2.1, 2.1]);
    e.titles = [{ id: 't', text: 'Two', start: 2.5, length: 1 }];
    e.captions = [{ id: 'c', text: 'Hello', start: 2.6, length: 1 }];
    e.moments = [{ ...newMoment('light', 2.1, 4.2), start: 2.1, length: 2.1 }];
    e.sounds.push({ ...e.sounds[0]!, id: 'door', assetId: 'door', name: 'door', start: 3, length: 0.5, full: 0.5 });
    const after = run(e);
    expect(after.titles[0]!.start).toBeCloseTo(2.65);
    expect(after.captions![0]).toMatchObject({ start: 2.75, length: 1 });
    expect(after.moments![0]!.start).toBeCloseTo(2.25);
    expect(after.moments![0]!.start + after.moments![0]!.length).toBeCloseTo(lengthOf({ ...after, sounds: [] }));
    expect(after.sounds.map(s => s.start)).toEqual([0, 3.15]);
  });
  it('leaves a voiceover and its captions in place', () => {
    const { e } = film([2.1, 2.1, 2.1]);
    e.sounds.push({ ...e.sounds[0]!, id: 'voice', assetId: 'voice', name: 'voice', start: 1, length: 4 });
    e.captions = [{ id: 'c', text: 'Hello', start: 2.6, length: 1 }];
    const after = run(e);
    expect(after.sounds[1]!.start).toBe(1);
    expect(after.captions![0]!.start).toBe(2.6);
  });
  it('drops a caption only with its footage and holds a short title on screen', () => {
    const { e } = film([2.1, 2.1], 2.1);
    e.captions = [{ id: 'kept', text: 'Hi', start: 0.5, length: 1 }, { id: 'gone', text: 'Bye', start: 1.8, length: 0.3 }];
    e.titles = [{ id: 't', text: 'One', start: 1.1, length: 1 }];
    const cuts = planBeatCuts(e, e.sounds[0]!, grid());
    expect(captionsLost(e, e.sounds[0]!, cuts)).toBe(1);
    const after = moveOntoBeat(e, e.sounds[0]!, cuts);
    expect(after.captions!.map(c => c.id)).toEqual(['kept']);
    expect(after.titles[0]).toMatchObject({ start: 0.75, length: 1 });
  });
  it('offers only sounds that stay where they are', () => {
    const { e } = film([2]);
    e.sounds.push({ ...e.sounds[0]!, id: 'line', follow: { shotId: e.clips[0]!.id, delay: 0 } });
    expect(beatSources(e).map(s => s.id)).toEqual([e.sounds[0]!.id]);
  });
});
