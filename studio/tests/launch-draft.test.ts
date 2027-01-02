import { describe, expect, it } from "vitest";
import { startModels, startOptions, startPath, type LaunchMode } from "@/lib/launch-draft";
import { initialDraft } from "@/components/studio/draft";
import { handoffKey } from "@/lib/composer";
import { studioCatalog } from "@/lib/studio-catalog";
import { localImage, localVideo, localEdit } from "@/lib/self-hosted-studios";

const configs = { image: localImage, video: localVideo, edit: localEdit };
const asset = "/api/files/uploads/2026-12-29/evidence.png";
const text = "Coffee & steam + rain? 50% light #sun";

function open(mode: LaunchMode, query: string) {
  const cfg = configs[mode];
  const models = studioCatalog(cfg).models;
  return initialDraft(cfg, new URLSearchParams(handoffKey(query)), "open", {
    getModel: id => models.find(m => m.id === id), getPreset: () => undefined,
  });
}

describe("public launchers and their studio drafts", () => {
  for (const mode of ["video", "image", "edit"] as const) {
    for (const { id } of startModels[mode]) {
      it("hands the exact settings to " + id + " without starting a job", () => {
        const { shapes, lengths } = startOptions(mode, id);
        for (const aspect of shapes.length ? shapes : [undefined]) {
          for (const seconds of lengths.length ? lengths : [undefined]) {
            const image = mode === "image" ? undefined : asset;
            const path = startPath({ mode, id, image, aspect, seconds, prompt: text });
            const link = new URL(path, "https://studio.invalid");
            expect(link.pathname).toBe("/" + mode);
            expect(link.searchParams.has("go")).toBe(false);
            const draft = open(mode, link.search);
            expect(draft.modelId).toBe(id);
            expect(draft.prompt).toBe(text);
            if (aspect) expect(draft.params.aspectRatio).toBe(aspect);
            if (seconds) expect(draft.params.duration).toBe(seconds);
            expect(draft.slots.image?.ref).toBe(image);
          }
        }
      });
    }
  }
  it("keeps the model default when a duration or aspect is unsupported", () => {
    const draft = open("video", "?model=oss-wan22-5b&seconds=7&aspect=99:1");
    expect(draft.params).toMatchObject({ duration: 5, aspectRatio: "16:9" });
    expect(startPath({ mode: "image", id: "unknown", prompt: "" })).toBe("/image?model=oss-z-image-turbo");
  });
  it("rejects invalid photo inputs before navigation", () => {
    for (const image of [undefined, "https://example.invalid/a.png", "/api/files/../a.png", "/api/files/a.mp4"]) {
      expect(() => startPath({ mode: "edit", image, prompt: text, id: "" })).toThrow();
    }
    expect(() => startPath({ mode: "image", image: asset, prompt: text, id: "" })).toThrow();
  });
});

it("passes an API draft through to the selected cloud engine without pinning a local model", () => {
  const path = startPath({ mode: "video", id: "oss-wan21-compact", api: true, image: asset, prompt: text, aspect: "9:16", seconds: 5 });
  const params = new URL(path, "https://studio.invalid").searchParams;
  expect(Object.fromEntries(params)).toEqual({ image: asset, prompt: text, aspect: "9:16", seconds: "5" });
});
