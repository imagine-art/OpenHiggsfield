import { describe, expect, it } from "vitest";
import { soundRows } from "@/components/editor/edit";

describe("selectable sounds on the timeline", () => {
  it("keeps a shorter sound reachable when it is entirely covered by a selected clip", () => {
    const sounds = [{ start: 0, length: 2.2 }, { start: 0, length: 1 }];
    expect(soundRows(sounds, 60)).toEqual({ count: 2, rows: [0, 1] });
    sounds[1]!.start = 0.5;
    expect(soundRows(sounds, 60)).toEqual({ count: 2, rows: [0, 1] });
  });

  it("reuses a free row without reordering the underlying tracks", () => {
    const sounds = [{ start: 1.5, length: 1 }, { start: 0, length: 5 }, { start: 0.5, length: 1 }];
    expect(soundRows(sounds, 60)).toEqual({ count: 2, rows: [1, 0, 1] });
    expect(sounds.map((clip) => clip.start)).toEqual([1.5, 0, 0.5]);
  });

  it("reserves room for short clips at low zoom and leaves an empty track when silent", () => {
    const sounds = [{ start: 0, length: 0.2 }, { start: 0.2, length: 0.2 }];
    expect(soundRows(sounds, 10).count).toBe(2);
    expect(soundRows(sounds, 60).count).toBe(1);
    expect(soundRows([], 60)).toEqual({ count: 1, rows: [] });
  });
});
