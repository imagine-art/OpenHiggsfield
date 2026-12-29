import { describe, expect, it } from "vitest";
import { fitShortsCut, readShortsCut, shortsEdit } from "@/components/shorts/shorts-cut";

const video = "/api/files/uploads/clip.mp4";
const settings = { video, start: "1.25", end: "6.75", ratio: "16:9" };
const cut = { startTime: 1.25, endTime: 6.75 };
describe("Shorts selection", () => {
  it("caps AAC padding at the end of the last video frame", () => {
    expect(fitShortsCut({ startTime: 0, endTime: 2.57 }, 2.5)).toEqual({ startTime: 0, endTime: 2.5 });
    expect(fitShortsCut({ startTime: 1, endTime: 8.08 }, 8)).toEqual({ startTime: 1, endTime: 8 });
    expect(fitShortsCut(cut, 8)).toEqual(cut);
  });
  it("restores the selected range, source and orientation as one handoff", () => {
    expect(readShortsCut(new URLSearchParams(settings))).toEqual({ url: video, range: cut, ratio: "16:9" });
  });
  it("ignores stale times without a local video and malformed or impossible selections", () => {
    for (const video of ["", "/api/files/../clip", "/api/files/uploads/a.mp4?path=x", "https://other.site/clip.mp4"]) {
      expect(readShortsCut(new URLSearchParams({ ...settings, video }))).toEqual({ url: null, range: null, ratio: "16:9" });
    }
    for (const end of ["", "3.2", "240", "1e10", "6.433", "NaN", "-7"]) {
      expect(readShortsCut(new URLSearchParams({ ...settings, end, ratio: "8:9" }))).toEqual({ url: video, range: null, ratio: "9:16" });
    }
  });
  it("keeps the full original behind the trimmed edit with the chosen output ratio", () => {
    const doc = shortsEdit(video, "Pier.mp4", 12, cut, "16:9");
    expect(doc.name).toBe("Pier");
    expect(doc.aspect).toBe("16:9");
    expect(doc.clips).toHaveLength(1);
    expect(doc.clips[0]).toMatchObject({ kind: "video", assetId: video, start: 0, from: 1.25, length: 5.5, full: 12, volume: 1 });
  });
  it("won't open a selection outside the clip or a temporary file", () => {
    expect(() => shortsEdit(video, "Pier.mp4", 6, cut, "16:9")).toThrow(/past/);
    expect(() => shortsEdit("blob:sample", "Pier.mp4", 8, cut, "16:9")).toThrow(/uploaded/);
  });
});
