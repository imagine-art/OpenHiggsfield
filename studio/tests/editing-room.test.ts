import { describe, expect, it } from "vitest";
import { activeAt, localVideo, parseRoom, progress, shots, type Layer } from "@/components/editing-room/room";
import { localSelection } from "@/components/av/video-selection";

const range = { startTime: 1, endTime: 4 };
const layer: Layer = { ...range, id: "layer-a", type: "light", amount: -44, mask: [{ width: 18, points: [{ x: 0.24, y: 0.74 }] }] };
const doc = { range, layers: [layer], cuts: [3] };
const url = "/api/files/uploads/card.mp4";

describe("Editing Room", () => {
  it("keeps edits confined to a half-open interval and respects mute", () => {
    expect(activeAt(layer, 0.99)).toBe(false);
    expect(activeAt(layer, 1)).toBe(true);
    expect(activeAt(layer, 4)).toBe(false);
    expect(activeAt({ ...layer, muted: true }, 2)).toBe(false);
    expect([0, 1, 2.5, 4, 7].map((t) => progress(layer, t))).toEqual([0, 0, 0.5, 1, 1]);
  });
  it("joins detected and hand-placed cuts without zero-length shots", () => {
    expect(shots(8, [4, 2, 0, 2.3, 3.99, 4, 7.8, NaN])).toEqual([
      { startTime: 0, endTime: 2 }, { startTime: 2, endTime: 3.99 }, { startTime: 3.99, endTime: 8 },
    ]);
  });
  it("restores the sequence, strength, mask, and replacement", () => {
    const seq = { ...doc, layers: [layer, { ...layer, id: "b", type: "replace", replacement: url }] };
    expect(parseRoom(seq, 8)).toEqual(seq);
    expect(parseRoom(seq, 3)).toBeNull();
    expect(parseRoom({ ...seq, layers: [layer, layer] }, 8)).toBeNull();
    expect(parseRoom({ ...seq, layers: Array(25).fill(layer) }, 8)).toBeNull();
    expect(parseRoom({ ...seq, cuts: [-1] }, 8)).toBeNull();
  });
  it("rejects broken masks, unknown transforms and unsafe replacement locations", () => {
    for (const bad of [
      { type: "constructor" }, { type: "replace", replacement: "blob:stand-in" }, { amount: -101 },
      { mask: [{ width: 30, points: [] }] }, { mask: [{ width: 10, points: [{ x: 10, y: 0.4 }] }] },
      { mask: [{ width: 10, points: Array(257).fill({ x: 0.6, y: 1 }) }] },
    ]) expect(parseRoom({ ...doc, layers: [{ ...layer, ...bad }] }, 8)).toBeNull();
  });
  it("only reopens local selections that fit a tool's limits", () => {
    const query = (video: string) => new URLSearchParams({ video, start: "1", end: "4" });
    for (const path of ["blob:x", "https://example.com/a.mp4", "/api/files/../private.mp4", url + "?src=x"]) {
      expect(localVideo(path)).toBe(false);
      expect(localSelection(query(path), 0.5)).toEqual({ url: null, range: null });
    }
    expect(localSelection(query(url), 0.5)).toEqual({ url, range });
    expect(localSelection(query(url), 4)).toEqual({ url, range: null });
    expect(localSelection(query(url), 1, 2)).toEqual({ url, range: null });
  });
});
