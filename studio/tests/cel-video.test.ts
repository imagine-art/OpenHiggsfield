import { describe, expect, it } from "vitest";
import { defaults, inkPixels, looks, palette, readPlan, shortLink } from "@/components/cel-video/cel";
import { getShortsPreset } from "@/lib/catalog/shorts";

const video = "/api/files/video/film.mp4";
const cut = { startTime: 1.5, endTime: 45.5 };
const preset = { ...defaults, video, range: cut, references: ["/api/files/stills/a.png"] };
const rgba = (...values: number[]) => new Uint8ClampedArray(values);

describe("Cel video", () => {
  it("accepts a 44-second selection and strips stale preview data", () => {
    expect(readPlan({ ...preset, preview: "blob:old" })).toEqual(preset);
    expect(readPlan({ ...preset, range: { ...cut, endTime: 45.52 } })).toBeNull();
    expect(readPlan({ ...preset, references: Array(11).fill(preset.references[0]) })).toBeNull();
    for (const value of ["https://invalid.example/demo", "blob:local", "/api/files/../temp.mp4"]) {
      expect(readPlan({ ...preset, video: value })).toBeNull();
      expect(readPlan({ ...preset, sound: value })).toBeNull();
      expect(readPlan({ ...preset, references: [value] })).toBeNull();
    }
  });
  it("maps each local treatment to a selectable model preset with a real cut", () => {
    for (const { preset } of looks) {
      expect(getShortsPreset(preset)?.id).toBe(preset);
      const params = new URLSearchParams(shortLink(video, preset, cut).split("?")[1]);
      expect(params.get("video")).toBe(video);
      expect(params.get("start")).toBe("1.50");
      expect(params.get("end")).toBe("45.50");
    }
    expect(() => shortLink(video, "bad&id=id", cut)).toThrow();
    expect(() => shortLink(video, looks[0].preset, { ...cut, endTime: 2 })).toThrow();
  });
  it("weights each reference equally while ignoring transparent pixels", () => {
    const red = rgba(180, 80, 60, 255);
    const blue = rgba(100, 90, 220, 255);
    const both = palette(0, [red, blue]);
    expect(both).toEqual(palette(0, [rgba(...red, ...red), blue, rgba(0, 230, 140, 0)]));
    expect(both).not.toEqual(palette(0, [red]));
    expect(both).not.toEqual(palette(0, [blue]));
  });
  it("draws a contour only along the step, even on the last scanline", () => {
    const colors = palette(0, []);
    const data = rgba(200, 200, 200, 255, 20, 20, 20, 255, 220, 220, 220, 255);
    inkPixels(data, 3, colors, false);
    expect(Array.from(data)).toEqual([...colors[0], 255, ...colors[0], 255, ...colors[4], 255]);
    expect(() => inkPixels(data, 0, colors, true)).toThrow();
    expect(() => inkPixels(data, 2, colors, false)).toThrow();
  });
});
