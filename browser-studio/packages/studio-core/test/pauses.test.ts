import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { addClip, changeClip, exportEditBundle, keep, lengthOf, newEdit, newMoment, planPauses, readEditBundle, removePauses, renderedMoment, setTransition, syncAnimatic, timeAfter, type Edit } from '../src/index.ts';

const video = (name: string, length = 4) => ({ assetId: name, kind: 'video' as const, name, length, full: length });
const audio = (name: string, length: number) => ({ assetId: name, kind: 'audio' as const, name, length, full: length });
const shots = (...lengths: number[]) => lengths.reduce((e, length, i) => addClip(e, video('abc'[i]!, length)), newEdit());
const everything = (e: Edit) => new Set(e.sounds.map(s => s.id));
const spans = (list: { start: number; length: number; from?: number }[]) => list.map(c => [c.start, c.length, c.from]);

describe('planning', () => {
  it('keeps a margin around speech but none outside the film', () => {
    expect(planPauses(shots(10), [{ start: 0, end: 1 }, { start: 4, end: 5 }, { start: 9, end: 10 }], 0.2).map(c => [c.start, c.end]))
      .toEqual([[0, 0.8], [4.2, 4.8], [9.2, 10]]);
  });
  it('drops a pause that the margins use up', () => {
    expect(planPauses(shots(10), [{ start: 4, end: 4.45 }], 0.2)).toEqual([]);
  });
  it('cuts around transitions and rendered sections', () => {
    const e = setTransition(shots(4, 4), 0, 'fade', 1);
    expect(planPauses(e, [{ start: 2, end: 5 }], 0).map(c => [c.start, c.end])).toEqual([[2, 3], [4, 5]]);
    const after = removePauses(e, planPauses(e, [{ start: 2, end: 5 }], 0), new Set());
    expect(after.clips.find(c => c.transition)?.transition).toMatchObject({ kind: 'fade', length: 1 });
    expect(lengthOf(after)).toBe(lengthOf(e) - 2);
    e.moments = [renderedMoment(5, 1, { assetId: 'r', label: 'r', full: 1, from: 0 })];
    expect(planPauses(e, [{ start: 4.5, end: 6.6 }], 0).map(c => [c.start, c.end])).toEqual([[4.5, 5], [6, 6.6]]);
  });
  it('never leaves a picture too short to edit', () => {
    const e = shots(4, 4);
    const cuts = planPauses(e, [{ start: 0.05, end: 1 }, { start: 1.05, end: 3.9 }, { start: 4.1, end: 7.95 }], 0);
    const after = removePauses(e, cuts, new Set());
    expect(Math.min(...after.clips.map(c => c.length))).toBeGreaterThanOrEqual(0.2);
  });
  it('says what a pause would take with it', () => {
    const e = shots(2, 2, 2);
    e.titles = [{ id: 't', text: 'Intro', start: 0, length: 1 }];
    e.captions = [{ id: 'c', text: '[door]', start: 4.5, length: 0.3 }];
    expect(planPauses(e, [{ start: 0, end: 1.5 }, { start: 1.8, end: 4 }, { start: 4.3, end: 5 }], 0).map(c => c.loses)).toEqual(['title', 'shot', 'caption']);
    expect(planPauses({ ...shots(6), moments: [{ ...newMoment('light', 2, 6), length: 1 }] }, [{ start: 1, end: 4 }], 0)[0]!.loses).toBe('effect');
  });
  it('keeps the identity of a pause when the margin changes', () => {
    const ids = [0, 0.3].map(keep => planPauses(shots(10), [{ start: 4, end: 6 }], keep)[0]!.id);
    expect(ids[0]).toBe(ids[1]);
  });
});

describe('removing', () => {
  it.each(['a video', 'a picture'])('keeps a line that is waiting for %s to be longer', (kind) => {
    let e = kind === 'a video' ? shots(10) : addClip(newEdit(), { assetId: 'a', kind: 'image', name: 'a', length: 10, full: 60 });
    e = addClip(e, audio('line', 3));
    e.sounds[0]!.follow = { shotId: e.clips[0]!.id, delay: 12 };
    e = syncAnimatic(e);
    expect(e.sounds[0]!.length).toBe(0);
    const next = removePauses(e, [{ start: 2, end: 3 }], everything(e));
    expect(next.sounds).toMatchObject([{ name: 'line', length: 0, follow: { shotId: e.clips[0]!.id, delay: 12 } }]);
    // It is heard again once the shot is long enough.
    expect(syncAnimatic({ ...next, clips: next.clips.map((c, i) => i ? c : { ...c, length: 14 }) }).sounds[0]!.length).toBeGreaterThan(0);
  });
  it('cuts picture and heard sound at the same source times', () => {
    const e = addClip(shots(10), audio('voice', 8)); e.sounds[0]!.start = 1; e.sounds[0]!.from = 0;
    const next = removePauses(e, [{ start: 2, end: 3 }, { start: 5, end: 7 }], everything(e));
    expect(spans(next.clips)).toEqual([[0, 2, 0], [2, 2, 3], [4, 3, 7]]);
    expect(spans(next.sounds)).toEqual([[1, 1, 0], [2, 2, 2], [4, 2, 6]]);
    expect(lengthOf(next)).toBe(7);
    expect(new Set([...next.clips, ...next.sounds].map(c => c.id)).size).toBe(6);
    expect(e.clips).toHaveLength(1);
  });
  it('lets music play on and end with the film', () => {
    const e = addClip(shots(10), audio('music', 10));
    const next = removePauses(e, [{ start: 2, end: 3 }, { start: 5, end: 7 }], new Set());
    expect(spans(next.sounds)).toEqual([[0, 7, 0]]);
  });
  it('keeps a sound effect that sits inside a removed pause', () => {
    const e = addClip(shots(10), audio('bell', 0.5)); e.sounds[0]!.start = 4;
    expect(spans(removePauses(e, [{ start: 3, end: 6 }], new Set()).sounds)).toEqual([[3, 0.5, 0]]);
  });
  it('shortens a still instead of splitting it', () => {
    const e = addClip(newEdit(), { assetId: 'p', kind: 'image', name: 'p', length: 6, full: 60 });
    expect(spans(removePauses(e, [{ start: 1, end: 2 }, { start: 3, end: 5 }], new Set()).clips)).toEqual([[0, 3, 0]]);
  });
  it('keeps transitions on both sides of a shot that is cut', () => {
    const e = setTransition(setTransition(shots(4, 6, 4), 0, 'fade', 1), 1, 'push', 1);
    const next = removePauses(e, planPauses(e, [{ start: 5, end: 6 }], 0), new Set());
    expect(next.clips.map(c => [c.start, c.length, c.transition?.kind])).toEqual([[0, 4, 'fade'], [3, 2, undefined], [5, 3, 'push'], [7, 4, undefined]]);
    expect(lengthOf(next)).toBe(lengthOf(e) - 1);
  });
  it('keeps linked sound in sync, and linked if its own shot is untouched', () => {
    const e = addClip(addClip(shots(4, 4), audio('one', 3)), audio('two', 3));
    e.sounds[0]!.follow = { shotId: e.clips[0]!.id, delay: 1 };
    e.sounds[1]!.follow = { shotId: e.clips[1]!.id, delay: 0.5 };
    const linked = syncAnimatic(e);
    const next = removePauses(linked, [{ start: 2, end: 3 }], everything(linked));
    expect(spans(next.sounds)).toEqual([[1, 1, 0], [2, 1, 2], [3.5, 3, 0]]);
    expect(next.sounds.map(s => !!s.follow)).toEqual([false, false, true]);
  });
  it('keeps a linked soundtrack linked', () => {
    const e = addClip(shots(6), audio('score', 20)); e.sounds[0]!.follow = { delay: 3 };
    const next = removePauses(syncAnimatic(e), [{ start: 1, end: 2 }], new Set());
    expect(next.sounds[0]).toMatchObject({ start: 2, length: 3, follow: { delay: 2 } });
  });
  it('moves and shortens titles, captions and effects', () => {
    const e = shots(10);
    e.titles = [{ id: 't', text: 'T', start: 6, length: 2 }];
    e.captions = [{ id: 'a', text: 'over the cut', start: 1, length: 2 }, { id: 'b', text: 'gone', start: 2.2, length: 0.5 }, { id: 'c', shotId: e.clips[0]!.id, text: 'whole shot', start: 0, length: 10 }];
    e.moments = [{ ...newMoment('camera', 5, 10), length: 3 }];
    const next = removePauses(e, [{ start: 2, end: 4 }], new Set());
    expect(next.titles[0]).toMatchObject({ start: 4, length: 2 });
    expect(next.captions!.map(c => [c.id, c.start, c.length])).toEqual([['a', 1, 1], ['c', 0, 8]]);
    expect(next.moments![0]).toMatchObject({ start: 3, length: 3 });
  });
  it('does not drift over hundreds of cuts', () => {
    const e = addClip(shots(600), audio('voice', 600));
    const cuts = planPauses(e, Array.from({ length: 299 }, (_, i) => ({ start: i * 2 + 1.007, end: i * 2 + 1.74 })), 0.05);
    const next = removePauses(e, cuts, everything(e));
    expect(cuts).toHaveLength(299);
    expect(next.clips.map(c => [c.start, c.from, c.length])).toEqual(next.sounds.map(c => [c.start, c.from, c.length]));
    expect(lengthOf(next)).toBeCloseTo(timeAfter(cuts, 600), 6);
  });
  it('gives back the same edit without cuts', () => { const e = shots(3); expect(removePauses(e, [], new Set())).toBe(e); });
  it('can still be shared as an editable timeline', async () => {
    const clip = { ...video('v', 10), assetId: await keep(new Blob(['video'], { type: 'video/mp4' })) };
    const voice = { ...audio('voice', 9), assetId: await keep(new Blob(['voice'], { type: 'audio/wav' })) };
    let e = addClip(addClip(newEdit('Talk'), clip), voice);
    e = changeClip(e, e.clips[0]!.id, { from: 0.5, length: 9.5 });
    e.sounds[0]!.follow = { shotId: e.clips[0]!.id, delay: 0.5 };
    const next = removePauses(syncAnimatic(e), planPauses(e, [{ start: 2, end: 3 }, { start: 5, end: 8 }], 0.1), everything(e));
    const copy = await (await readEditBundle(await exportEditBundle(next))).importCopy();
    expect(spans(copy.clips)).toEqual(spans(next.clips)); expect(spans(copy.sounds)).toEqual(spans(next.sounds));
  });
});
