import { describe, expect, it, vi } from "vitest";
import { templateDetail, templateIds } from "@/lib/canvas-template-cards";
import { coverArt } from "@/lib/cover-art";
import { GET } from "@/app/brand/art/[...file]/route";
import { STARTERS, starterCards, starterIds } from "@/lib/starters/catalog";
import { APPS } from "@/lib/catalog";
import { exampleRow, exampleSurfaces } from "@/lib/examples/catalog";
import { toPresetCard } from "@/lib/preset-card-data";
import { presetCover } from "@/lib/preset-covers";
import { getSetting, validateSetting } from "@/server/settings";

vi.mock("@/lib/illustrated", () => ({ ILLUSTRATED: true }));

describe("Studio without recordings", () => {
  it("keeps the same decoration across thumbnail sizes and formats", () => {
    expect(coverArt("presets/thumb/app-cats.webp")).toEqual(coverArt("presets/app-cats.jpg"));
    expect(coverArt("video.svg")).not.toEqual(coverArt("image.svg"));
    expect(coverArt("video.svg")).toContain("<svg ");
  });

  it("returns inert artwork only for bounded image paths", async () => {
    const get = (path: string) => GET(new Request("http://localhost/"), { params: Promise.resolve({ file: [path] }) });
    const res = await get("my-unique-string.svg");
    expect(res.headers.get("content-type")).toEqual("image/svg+xml");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(await res.text()).not.toContain("my-unique-string");
    for (const name of ["<b>.svg", "clip.mp4", "demo.json", "a".repeat(321) + ".jpg"]) {
      expect((await get(name)).status).toEqual(404);
    }
  });

  it("keeps editable starter projects and recognises old links to omitted sample files", () => {
    expect(starterCards("cinema", { all: true }).length).toBeGreaterThan(0);
    expect(starterIds("elements").length).toBeGreaterThan(0);
    expect(starterCards("elements", { all: true })).toEqual([]);
    for (const starter of STARTERS) {
      expect(starter.samples?.length ?? 0).toBe(0);
      expect(starter.tryIn).toBeUndefined();
    }
  });

  it("keeps every Canvas board editable without missing example inputs", () => {
    for (const id of templateIds()) {
      const board = templateDetail(id)!;
      expect(board.inputs.every(input => !input.sample)).toBe(true);
      expect(board.oneStep?.href ?? "").not.toContain("example=");
    }
  });

  it("retains the apps and never offers a missing recording as input or output", () => {
    expect(APPS.length).toBeGreaterThan(100);
    for (const app of APPS) {
      expect(toPresetCard(app).preview.video).toBeUndefined();
      expect(presetCover(app.id)?.video).toBeUndefined();
    }
    expect(exampleSurfaces()).toEqual([]);
    expect(exampleRow("studio:video")).toBeNull();
    expect(getSetting("demoMode")).toBe("off");
    expect(() => validateSetting("demoMode", "on", "api")).toThrow(/unavailable/);
  });
});
