import { describe, expect, it } from "vitest";
import { filmDraft, frames } from "@/components/launch/film-draft";
import { initialDraft } from "@/components/studio/draft";
import { CINEMA_CROP, SOUL_ASPECTS } from "@/lib/catalog/soul";
import { handoffKey } from "@/lib/composer";
import { localEdit, localImage } from "@/lib/self-hosted-studios";
import { studioCatalog } from "@/lib/studio-catalog";

const prompt = "Wind in the trees + red & gold #2?go=1";
function open(path: string) {
  const url = new URL(path, "https://studio.invalid");
  const studio = url.pathname === "/image" ? localImage : localEdit;
  expect(url.searchParams.has("go")).toBe(false);
  const { models } = studioCatalog(studio);
  return initialDraft(studio, new URLSearchParams(handoffKey(url.search)), "open", {
    getModel: id => models.find(m => m.id === id), getPreset: () => undefined,
  });
}

describe("Film portrait launch", () => {
  it("offers every supported shape, including the widescreen crop", () => {
    expect([...frames].sort()).toEqual([...SOUL_ASPECTS, CINEMA_CROP].sort());
  });
  it.each(frames)("opens the film model at %s without starting generation", (shape) => {
    const path = filmDraft("  " + prompt + "  ", shape);
    expect(path).toMatch(/^\/image\?/);
    expect(open(path)).toMatchObject({ modelId: "fuobe-soul-cinema", prompt, params: { aspectRatio: shape } });
  });
  it("transfers a local reference to an editor that supports pictures", () => {
    const ref = "/api/files/uploads/2026-12-29/railway.png";
    const path = filmDraft(prompt, "21:9", ref);
    expect(path).toMatch(/^\/edit\?/);
    expect(path).not.toContain("aspect=");
    expect(open(path)).toMatchObject({ modelId: "oss-qwen-edit", prompt, slots: { image: { ref } } });
  });
  it("rejects empty, unsupported and unsafe inputs before navigation", () => {
    for (const text of [" ", "x".repeat(1601)]) expect(() => filmDraft(text, "1:1")).toThrow();
    expect(() => filmDraft(prompt, "2:9")).toThrow();
    for (const file of ["", "https://example.invalid/x.png", "/api/files/../x.png", "/api/files/audio.wav"]) {
      expect(() => filmDraft(prompt, "1:1", file)).toThrow();
    }
  });
});
