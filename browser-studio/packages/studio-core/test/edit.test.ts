import { describe, expect, it } from 'vitest';
import { addClip, changeClip, clipAt, clipVolume, lengthOf, removePauses, soundFades, soundVolume, sourceAt, speedOf, moveClip, newEdit, parseCaptions, removeItem, setTransition, splitAt, transitionLimit, writeCaptions } from '../src/index.ts';

const edit = () => ['a', 'b', 'c'].reduce((e, name) => addClip(e, { assetId: name, kind: 'video', name, length: 4, full: 4 }), newEdit());

describe('picture overlaps', () => {
  it('packs old edits, shortens picture only and mixes both volumes', () => {
    const old = edit(); expect(lengthOf(old)).toBe(12);
    const e = setTransition(changeClip(old, old.clips[0]!.id, { volume: 0.4 }), 0, 'fade', 2);
    expect(e.clips.map((c) => c.start)).toEqual([0, 2, 6]); expect(lengthOf(e)).toBe(10);
    expect(clipAt(e, 3)?.name).toBe('a'); expect(clipAt(e, 4)?.name).toBe('b');
    expect(clipVolume(e, 0, 3)).toBeCloseTo(0.2); expect(clipVolume(e, 1, 3)).toBeCloseTo(0.5);
    expect(lengthOf({ ...e, sounds: [{ ...e.clips[2]!, start: 9, kind: 'audio' }] })).toBe(13);
    expect(lengthOf(setTransition(e, 0))).toBe(12);
  });
  it('never spends the middle clip twice, even after a trim', () => {
    const a = setTransition(edit(), 1, 'left', 1.5);
    expect(transitionLimit(a, 0)).toBe(2.5);
    const b = setTransition(a, 0, 'push', 20);
    expect(b.clips.map((c) => c.start)).toEqual([0, 1.5, 4]);
    const c = changeClip(b, b.clips[1]!.id, { length: 1 });
    expect(c.clips.map((clip) => clip.transition?.length)).toEqual([1, undefined, undefined]);
    expect(c.clips.map((clip) => clip.start)).toEqual([0, 3, 4]);
  });
  it('keeps the two outside joins across a split and rejects cuts inside them', () => {
    const e = setTransition(setTransition(edit(), 0, 'up', 1), 1, 'black', 1); const id = e.clips[1]!.id;
    for (const at of [3.5, 6.5]) expect(splitAt(e, id, at).clips).toEqual(e.clips);
    const next = splitAt(e, id, 5);
    expect(next.clips.map((c) => [c.start, c.from, c.transition?.kind])).toEqual([[0, 0, 'up'], [3, 0, undefined], [5, 2, 'black'], [6, 0, undefined]]);
    expect(lengthOf(next)).toBe(lengthOf(e));
  });
  it('drops only transitions whose neighbours change', () => {
    const e = setTransition(edit(), 0, 'zoom', 1);
    expect(moveClip(e, e.clips[2]!.id, -2).clips[1]!.transition?.kind).toBe('zoom');
    expect(moveClip(e, e.clips[0]!.id, 1).clips.some((c) => c.transition)).toBe(false);
    const next = removeItem(e, e.clips[1]!.id);
    expect(next.clips[0]!.transition).toBeUndefined(); expect(lengthOf(next)).toBe(8);
  });
});

describe('clip speed', () => {
  const fast = (speed: number) => { const e = edit(); return changeClip(changeClip(e, e.clips[0]!.id, { from: 1, length: 2 }), e.clips[0]!.id, { speed }); };
  it('keeps the same part of the source and moves what follows', () => {
    const e = fast(2); const [a, b] = e.clips;
    expect([a!.from, a!.length, b!.start]).toEqual([1, 1, 1]);
    expect([sourceAt(a!, 0), sourceAt(a!, 1)]).toEqual([1, 3]);
    expect(fast(.5).clips[0]!.length).toBe(4);
    expect(changeClip(e, a!.id, { speed: 1 }).clips[0]).toEqual({ ...fast(1).clips[0], id: a!.id });
    expect('speed' in fast(1).clips[0]!).toBe(false);
  });
  it('never reads past the end of the source and ignores speeds on pictures', () => {
    const e = changeClip(fast(4), fast(4).clips[0]!.id, {}); const id = e.clips[0]!.id;
    const long = changeClip(e, id, { length: 99 }).clips[0]!;
    expect(long.length).toBe(.75);
    expect(changeClip(e, id, { length: 99, speed: 3 }).clips[0]!.length).toBe(1);
    const still = addClip(newEdit(), { assetId: 'p', kind: 'image', name: 'p', length: 3, full: 60 });
    expect(speedOf(changeClip(still, still.clips[0]!.id, { speed: 2 }).clips[0]!)).toBe(1);
  });
  it('continues in the source after a cut or a removed pause', () => {
    const e = edit(); const id = e.clips[0]!.id; const slow = changeClip(e, id, { speed: .5 });
    expect(splitAt(slow, id, 3).clips.slice(0, 2).map(c => [c.from, c.length, c.speed])).toEqual([[0, 3, .5], [1.5, 5, .5]]);
    expect(removePauses(slow, [{ start: 2, end: 4 }], new Set()).clips.slice(0, 2).map(c => [c.from, c.length])).toEqual([[0, 2], [2, 4]]);
  });
});

describe('sound fades', () => {
  const song = () => { const e = addClip(newEdit(), { assetId: 's', kind: 'audio', name: 's', length: 10, full: 10 });
    return changeClip(e, e.sounds[0]!.id, { fadeIn: 2, fadeOut: 4, lower: 12, volume: 0.5 }); };
  it('follows both fades and shares a sound that became too short', () => {
    const e = song(); const s = e.sounds[0]!;
    expect([0, 1, 2, 6, 8, 10].map(t => soundVolume(s, t))).toEqual([0, .25, .5, .5, .25, 0]);
    expect(soundFades({ ...s, length: 3 })).toEqual({ enter: 1, leave: 2 });
    expect(soundVolume({ ...s, fadeIn: undefined, fadeOut: undefined }, 0)).toBe(.5);
  });
  it('keeps each fade on its own side of a cut', () => {
    const e = song();
    const want = [[2, undefined, 12], [undefined, 4, 12]];
    const shape = (x: typeof e) => x.sounds.map(s => [s.fadeIn, s.fadeOut, s.lower]);
    expect(shape(splitAt(e, e.sounds[0]!.id, 5))).toEqual(want);
    expect(shape(removePauses(e, [{ start: 4, end: 5 }], new Set([e.sounds[0]!.id])))).toEqual(want);
  });
});

describe('captions', () => {
  const source = '\uFEFFWEBVTT\r\n\r\nNOTE text\r\n\r\nname\r\n00:01.007 --> 00:03.500 align:center\r\n<i>Hi</i> &amp; bye\r\nLine two\r\n\r\n01:02:03.100 --> 01:02:04.999\r\nCafé';
  it.each(['srt', 'vtt'] as const)('round trips %s text and milliseconds', (format) => {
    const cues = parseCaptions(source); expect(cues[0]).toMatchObject({ start: 1.007, length: 2.493, text: 'Hi & bye\nLine two' });
    const out = writeCaptions(cues.toReversed(), format);
    expect(out).toContain(format === 'srt' ? '1\n00:00:01,007' : 'WEBVTT\n\n00:00:01.007');
    expect(parseCaptions(out).map(({ start, length, text }) => [start, length, text])).toEqual([[1.007, 2.493, 'Hi & bye\nLine two'], [3723.1, 1.899, 'Café']]);
  });
  it('writes SRT text as it is and escapes it only for WebVTT', () => {
    const [cue] = parseCaptions(source); const cues = [{ ...cue!, text: 'Q&A <3' }];
    expect(writeCaptions(cues, 'srt')).toContain('\nQ&A <3\n');
    expect(writeCaptions(cues, 'vtt')).toContain('\nQ&amp;A &lt;3\n');
    for (const format of ['srt', 'vtt'] as const) expect(parseCaptions(writeCaptions(cues, format))[0]!.text).toBe('Q&A <3');
  });
  it('reads short hours and leaves out placement codes and cues with no words', () => {
    const file = '1\n0:00:01,000 --> 0:00:02,500\n{\\an8}Upstairs\n\n2\n0:00:03,000 --> 0:00:04,000\n\n3\n0:00:04,000 --> 0:00:05,000\n{\\an8}\n\n4\n1:00:05,000 --> 1:00:06,000\nA {b} c';
    expect(parseCaptions(file).map(({ start, length, text }) => [start, length, text])).toEqual([[1, 1.5, 'Upstairs'], [3605, 1, 'A {b} c']]);
    expect(parseCaptions('WEBVTT\n\n00:01.000 --> 00:02.000\n&nbsp;\n\n00:02.000 --> 00:03.000\nTen&nbsp;km').map((c) => c.text)).toEqual(['Ten km']);
  });
  it('still refuses a file when words would be lost or nothing is left', () => {
    expect(() => parseCaptions('1\n00:00:01,000 --> 00:00:02,000\n\nWords after a gap')).toThrow();
    expect(() => parseCaptions('1\n00:00:01,000 --> 00:00:02,000\n')).toThrow();
  });
  it('counts captions independently from titles and removes just the chosen line', () => {
    const captions = parseCaptions(source); const titles = [{ ...captions[0]!, id: 'title' }];
    const e = { ...newEdit(), captions, titles }; expect(lengthOf(e)).toBeCloseTo(3724.999);
    const next = removeItem(e, captions[1]!.id); expect(next.titles).toEqual(titles); expect(lengthOf(next)).toBeCloseTo(3.5);
  });
  it.each(['', 'bad', 'WEBVTT\n\n00:10.000 --> 00:02.999\nbackwards', '1\n00:00:03,000 --> 00:61:07,000\na'])('rejects invalid cues', (file) => expect(() => parseCaptions(file)).toThrow());
});
