import { describe, expect, it } from "vitest";
import { checkDuration, initial, localVideo, placeVideo, restoreReframe, SHAPES, type Shape } from "@/components/reframe/geometry";

describe("local video reframing", () => {
  it("keeps only safe Library video URLs, ratios, placement and mode", () => {
    for (const source of ["/api/files/uploads/2026-12-28/d3-F.mp4", "/api/files/outputs/shot.WEBM"]) {
      expect(localVideo(source)).toBe(true);
      expect(restoreReframe({ ...initial, source, engine: "cloud" })).toEqual({ ...initial, source });
    }
    for (const bad of [
      { source: "/api/files/outputs/../x.mp4" }, { source: "https://example.org/ref.mov" }, { source: "blob:url" },
      { source: "/api/files/uploads/clip.svg" }, { ratio: "toString" }, { ratio: "1:2" }, { mode: "stretch" },
      { position: 101 }, { position: -1 }, { position: 0.5 }, { position: NaN },
    ]) expect(restoreReframe({ ...initial, ...bad })).toBeNull();
  });

  it("matches object fit and object position without stretching across every shape", () => {
    for (const ratio of Object.keys(SHAPES) as Shape[]) {
      const [width, height] = SHAPES[ratio];
      expect(width % 2 + height % 2).toBe(0);
      const [a, b] = ratio.split(":").map(Number);
      expect(width * b).toBe(height * a);
      for (const [sw, sh] of [[720, 1280], [1920, 1080], [111, 111], [193, 451]]) {
        for (const mode of ["crop", "fit"] as const) {
          for (const position of [0, 50, 100]) {
            const p = placeVideo(sw, sh, { ratio, mode, position });
            expect(p.w / p.h).toBeCloseTo(sw / sh);
            expect(p.left).toBeCloseTo((width - p.w) * position / 100);
            expect(p.top).toBeCloseTo((height - p.h) * position / 100);
            expect(Math.min(Math.abs(width - p.w), Math.abs(height - p.h))).toBeLessThan(0.001);
            if (mode === "crop") expect(Math.min(p.w / width, p.h / height)).toBeCloseTo(1);
            else expect(Math.max(p.w / width, p.h / height)).toBeCloseTo(1);
          }
        }
      }
    }
  });

  it("identifies the axis of movement and rejects invalid dimensions and duration", () => {
    expect(placeVideo(1920, 1080, initial).axis).toBe("horizontal");
    expect(placeVideo(1920, 1080, { ...initial, mode: "fit" }).axis).toBe("vertical");
    expect(placeVideo(720, 1280, initial).axis).toBeNull();
    expect(() => placeVideo(0, 1, initial)).toThrow();
    for (const seconds of [NaN, Infinity, 0, 61]) expect(() => checkDuration(seconds)).toThrow();
    expect(() => checkDuration(60)).not.toThrow();
  });
});
