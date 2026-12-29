import { describe, expect, it } from "vitest";
import { initialDraft } from "@/components/studio/draft";
import { getModel } from "@/lib/catalog";
import { localEdit, localImage, localInpaint, localVideo } from "@/lib/self-hosted-studios";
import { studioCatalog } from "@/lib/studio-catalog";
import { AUDIO_STUDIO, EDIT_STUDIO, IMAGE_STUDIO, INPAINT_STUDIO, VIDEO_STUDIO } from "@/lib/studios";
import manifest from "../workflows/comfyui/manifest.json";
import pins from "../workflows/comfyui/model-pins.json";

const files = new Map(Object.entries(pins));
const cases = [
  [localImage, IMAGE_STUDIO, "oss-z-image-turbo", "z-image-turbo-t2i", 12],
  [localEdit, EDIT_STUDIO, "oss-qwen-edit", "qwen-image-edit-2511-multi", 24],
  [localInpaint, INPAINT_STUDIO, "oss-moss-anypaint", "moss-anypaint-inpaint", 16],
  [localVideo, VIDEO_STUDIO, "oss-wan22-5b", "wan22-ti2v-5b", 12],
] as const;

describe("permissive starting models on a personal studio", () => {
  for (const [config, catalog, id, graph, vram] of cases) {
    it(`starts ${config.title} with ${id} on the open engine and keeps explicit choices`, () => {
      const slice = studioCatalog(config);
      const lookup = { getModel: (k: string) => slice.models.find((m) => m.id === k), getPreset: () => undefined };
      const fresh = initialDraft(config, new URLSearchParams(), "open", lookup);
      expect(fresh.modelId).toBe(id);
      expect(lookup.getModel(id)?.routes).toEqual(expect.arrayContaining([expect.objectContaining({ endpoint: graph, provider: "comfyui" })]));
      const cloud = initialDraft(config, new URLSearchParams(), "cloud", lookup);
      expect(cloud.modelId).toBe(catalog.defaultModels.cloud);
      const manual = initialDraft(config, new URLSearchParams({ model: catalog.defaultModels.open }), "open", lookup);
      expect(manual.modelId).toBe(catalog.defaultModels.open);
      expect(manifest.workflows.find((w) => w.id === graph)?.vramGb).toBe(vram);
    });
  }
  it("pins every required weight including fast editing and image-to-video", () => {
    const graphs = [...cases.map((c) => c[3]), "qwen-image-edit-2511-multi-fast", "wan22-ti2v-5b-i2v", "z-image-turbo-i2i"];
    for (const id of graphs) {
      const required = manifest.workflows.find((w) => w.id === id)!.models.filter((m) => !("optional" in m && m.optional));
      expect(required.length).toBeGreaterThan(0);
      for (const file of required) {
        expect(file.url).toMatch(/^https:\/\/huggingface\.co\//);
        expect(files.get(file.url)).toMatchObject({ sha256: expect.stringMatching(/^[a-f0-9]{64}$/), revision: expect.stringMatching(/^[a-f0-9]{40}$/) });
      }
    }
  });
  it("keeps speech on the MIT Chatterbox model with the Apache Kokoro option", () => {
    expect(getModel(AUDIO_STUDIO.defaultModels.open)?.routes[0].endpoint).toBe("tts-chatterbox-multilingual");
    expect(manifest.workflows.find((w) => w.id === "tts-chatterbox-multilingual")?.license).toMatch(/weights MIT/);
  });
});
