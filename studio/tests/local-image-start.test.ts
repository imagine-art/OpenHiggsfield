import { describe, expect, it } from "vitest";
import { initialDraft } from "@/components/studio/draft";
import { FIRST_PICTURE_MODELS, keepCreatingHref } from "@/lib/ai-setup/first-picture";
import { localStarter } from "@/lib/ai-setup/starter";
import { fileSteps } from "@/lib/gpu/file-steps";
import type { BadgeMap, FixStep } from "@/lib/gpu/types";
import { studioCatalog } from "@/lib/studio-catalog";
import { IMAGE_STUDIO } from "@/lib/studios";

describe("opening Image from ComfyUI setup", () => {
  const slice = studioCatalog(IMAGE_STUDIO);
  const byId = new Map([...slice.models, ...(slice.lookup ?? [])].map(model => [model.id, model]));
  const lookup = { getModel: (id: string) => byId.get(id), getPreset: () => undefined };

  it.each(FIRST_PICTURE_MODELS)("opens %s on a fresh page even with a cloud preference", id => {
    const link = new URL(keepCreatingHref(id), "http://localhost");
    const draft = initialDraft(IMAGE_STUDIO, link.searchParams, "cloud", lookup);
    expect(draft.modelId).toBe(id);
    expect(draft.prompt).toBe(link.searchParams.get("prompt"));
    expect(byId.get(draft.modelId)?.engine).toBe("open");
    expect(byId.get(draft.modelId)?.routes.some(r => r.provider === "comfyui" && r.op === "t2i")).toBe(true);
  });

  it("keeps hidden starter models out of the general picker", () => {
    expect(slice.models.some(m => m.id === "oss-sdxl")).toBe(false);
  });
});

describe("a starter from the active model check", () => {
  const map: BadgeMap = {
    connected: true,
    checkedAt: 123,
    vramGb: 24,
    models: { "oss-z-image-turbo#t2i": ["a", 1, 207, 0], "oss-sdxl#t2i": ["a", 1, 69, 0] },
    presets: {},
  };

  it("offers the smaller Apache-2.0 download unless a compatible model is installed", () => {
    expect(localStarter(map, 123)).toEqual({ model: "oss-z-image-turbo", gbTenths: 207 });
    expect(localStarter({ ...map, models: { ...map.models, "oss-flux1-schnell#t2i": ["a", 1, 90, 0] } }, 123))
      .toEqual({ model: "oss-flux1-schnell", gbTenths: 90 });
    expect(localStarter({ ...map, models: { ...map.models, "oss-flux1-schnell#t2i": ["r", 0, 0, 0] } }, 123))
      .toEqual({ model: "oss-flux1-schnell", gbTenths: 0 });
  });

  it("never selects a restricted model even if installed or the only option", () => {
    expect(localStarter({ ...map, models: { "oss-sdxl#t2i": ["r", 0, 0, 0], "oss-krea2-turbo#t2i": ["r", 0, 0, 0] } }, 123)).toBeUndefined();
    expect(localStarter(map, 123, { off: ["oss-z-image-turbo"] })).toBeUndefined();
    expect(localStarter({ ...map, vramGb: 8 }, 123)).toBeUndefined();
    expect(localStarter({ ...map, vramGb: undefined }, 123)).toBeUndefined();
  });

  it("respects disabled models and ignores missing nodes, unknown sizes and insufficient VRAM", () => {
    expect(localStarter(map, 123, { off: ["oss-sdxl"] })?.model).toBe("oss-z-image-turbo");
    expect(localStarter({ ...map, models: { "oss-z-image-turbo#t2i": ["a", 1, 0, 0], "oss-flux1-schnell#t2i": ["s", 2, 69, 0] } }, 123)).toBeUndefined();
    expect(localStarter({ ...map, models: {
      "oss-sdxl#t2i": ["s", 2, 69, 0], "oss-krea2-turbo#t2i": ["a", 1, 0, 0],
      "oss-z-image-turbo#t2i": ["g", 1, 207, 0], "oss-flux1-schnell#t2i": ["a", 2, 260, 0],
    } }, 123)).toBeUndefined();
  });

  it("does not reuse another check or disconnected device", () => {
    expect(localStarter(map, 124)).toBeUndefined();
    expect(localStarter({ ...map, connected: false }, 123)).toBeUndefined();
    expect(localStarter({ ...map, off: true }, 123)).toBeUndefined();
    expect(localStarter(undefined, 123)).toBeUndefined();
  });
});

describe("reviewing a download", () => {
  const step: FixStep = {
    id: "model", key: "file:checkpoints/test.safetensors", kind: "model", via: "manual",
    label: "SDXL", detail: "", commands: { bash: "", powershell: "" },
  };
  const file = { file: "test.safetensors", folder: "models/checkpoints", sha256: "d".repeat(64) };
  it("offers a model card without the individual file URL and shows a known checksum", () => {
    const url = "https://huggingface.co/owner/model/resolve/revision/test.safetensors";
    const [shown] = fileSteps({ steps: [{ ...step, download: { ...file, url } }] });
    expect(shown).toMatchObject({ card: "https://huggingface.co/owner/model", sha256: file.sha256, url });
  });
  it("keeps gated files on their sign-in page and omits malformed hashes", () => {
    const url = "https://huggingface.co/owner/model";
    const [shown] = fileSteps({ steps: [{ ...step, download: { ...file, url, page: true, sha256: "incomplete" } }] });
    expect(shown).toMatchObject({ url, page: true });
    expect(shown.card).toBeUndefined();
    expect(shown.sha256).toBeUndefined();
  });
});
