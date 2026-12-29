// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { describe, expect, it } from "vitest";
import {
  addClip,
  changeClip,
  clipAt,
  clipVolume,
  lengthOf,
  moveClip,
  newEdit,
  removeItem,
  setTransition,
  splitAt,
  transitionLimit,
} from "@/components/editor/edit";
import { parseCaptions, writeCaptions } from "@/components/editor/captions";

const edit = () => ["a", "b", "c"].reduce((e, name) => addClip(e, { assetId: name, kind: "video", name, length: 4, full: 4 }), newEdit());

describe("picture overlaps", () => {
  it("packs old edits, shortens picture only and mixes both volumes", () => {
    const old = edit();
    expect(lengthOf(old)).toBe(12);
    const e = setTransition(changeClip(old, old.clips[0]!.id, { volume: 0.4 }), 0, "fade", 2);
    expect(e.clips.map((c) => c.start)).toEqual([0, 2, 6]);
    expect(lengthOf(e)).toBe(10);
    expect(clipAt(e, 3)?.name).toBe("a");
    expect(clipAt(e, 4)?.name).toBe("b");
    expect(clipVolume(e, 0, 3)).toBeCloseTo(0.2);
    expect(clipVolume(e, 1, 3)).toBeCloseTo(0.5);
    expect(lengthOf({ ...e, sounds: [{ ...e.clips[2]!, start: 9, kind: "audio" }] })).toBe(13);
    expect(lengthOf(setTransition(e, 0))).toBe(12);
  });
  it("never spends the middle clip twice, even after a trim", () => {
    const a = setTransition(edit(), 1, "left", 1.5);
    expect(transitionLimit(a, 0)).toBe(2.5);
    const b = setTransition(a, 0, "push", 20);
    expect(b.clips.map((c) => c.start)).toEqual([0, 1.5, 4]);
    const c = changeClip(b, b.clips[1]!.id, { length: 1 });
    expect(c.clips.map((clip) => clip.transition?.length)).toEqual([1, undefined, undefined]);
    expect(c.clips.map((clip) => clip.start)).toEqual([0, 3, 4]);
  });
  it("keeps the two outside joins across a split and rejects cuts inside them", () => {
    const e = setTransition(setTransition(edit(), 0, "up", 1), 1, "black", 1);
    const id = e.clips[1]!.id;
    for (const at of [3.5, 6.5]) expect(splitAt(e, id, at).clips).toEqual(e.clips);
    const next = splitAt(e, id, 5);
    expect(next.clips.map((c) => [c.start, c.from, c.transition?.kind])).toEqual([
      [0, 0, "up"],
      [3, 0, undefined],
      [5, 2, "black"],
      [6, 0, undefined],
    ]);
    expect(lengthOf(next)).toBe(lengthOf(e));
  });
  it("drops only transitions whose neighbours change", () => {
    const e = setTransition(edit(), 0, "zoom", 1);
    expect(moveClip(e, e.clips[2]!.id, -2).clips[1]!.transition?.kind).toBe("zoom");
    expect(moveClip(e, e.clips[0]!.id, 1).clips.some((c) => c.transition)).toBe(false);
    const next = removeItem(e, e.clips[1]!.id);
    expect(next.clips[0]!.transition).toBeUndefined();
    expect(lengthOf(next)).toBe(8);
  });
});

describe("captions", () => {
  const source =
    "\uFEFFWEBVTT\r\n\r\nNOTE text\r\n\r\nname\r\n00:01.007 --> 00:03.500 align:center\r\n<i>Hi</i> &amp; bye\r\nLine two\r\n\r\n01:02:03.100 --> 01:02:04.999\r\nCafé";
  it.each(["srt", "vtt"] as const)("round trips %s text and milliseconds", (format) => {
    const cues = parseCaptions(source);
    expect(cues[0]).toMatchObject({ start: 1.007, length: 2.493, text: "Hi & bye\nLine two" });
    const out = writeCaptions(cues.toReversed(), format);
    expect(out).toContain(format === "srt" ? "1\n00:00:01,007" : "WEBVTT\n\n00:00:01.007");
    expect(parseCaptions(out).map(({ start, length, text }) => [start, length, text])).toEqual([
      [1.007, 2.493, "Hi & bye\nLine two"],
      [3723.1, 1.899, "Café"],
    ]);
  });
  it("counts captions independently from titles and removes just the chosen line", () => {
    const captions = parseCaptions(source);
    const titles = [{ ...captions[0]!, id: "title" }];
    const e = { ...newEdit(), captions, titles };
    expect(lengthOf(e)).toBeCloseTo(3724.999);
    const next = removeItem(e, captions[1]!.id);
    expect(next.titles).toEqual(titles);
    expect(lengthOf(next)).toBeCloseTo(3.5);
  });
  it.each(["", "bad", "WEBVTT\n\n00:10.000 --> 00:02.999\nbackwards", "1\n00:00:03,000 --> 00:61:07,000\na"])("rejects invalid cues", (file) =>
    expect(() => parseCaptions(file)).toThrow(),
  );
});
describe("timeline", () => {
  const clip = { assetId: "a", kind: "video" as const, name: "x", length: 4, full: 4 };
  it("packs, splits and trims", () => {
    let e = addClip(addClip(newEdit(), clip), clip);
    expect(lengthOf(e)).toBe(8);
    e = splitAt(e, e.clips[0]!.id, 1.5);
    expect(e.clips.map((c) => [c.start, c.from, c.length])).toEqual([
      [0, 0, 1.5],
      [1.5, 1.5, 2.5],
      [4, 0, 4],
    ]);
    e = changeClip(e, e.clips[1]!.id, { length: 99 });
    expect(e.clips[1]!.length).toBe(2.5);
    e = moveClip(e, e.clips[2]!.id, -2);
    expect(e.clips[0]!.length).toBe(4);
    expect(clipAt(e, 4.2)!.id).toBe(e.clips[1]!.id);
  });
});
