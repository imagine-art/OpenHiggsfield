import { expect, it } from "vitest";
import { MODELS, getModel, getPreset } from "@/lib/catalog";
import { IMAGINEART_SPECS } from "@/lib/catalog/imagineart.generated";
import { imagineArtView } from "@/lib/catalog/engines";
import { estimateCost, planGeneration } from "@/lib/catalog/plan";
import { buildPayload } from "@/lib/catalog/payload";
import type { GenInput } from "@/lib/catalog/types";

const routes = MODELS.flatMap((model) => model.routes.filter((r) => r.provider === "imagineart").map((route) => ({ model, route })));
const url = "https://example.org/file";
const list = (n: number) => Array.from({ length: n }, (_, i) => url + i);

it("covers every public endpoint once per task, grouped under its base model", () => {
  expect(IMAGINEART_SPECS).toHaveLength(74);
  expect(new Set(routes.map(({ route }) => route.endpoint))).toEqual(new Set(IMAGINEART_SPECS.map((s) => s.id)));
  expect(new Set(routes.map(({ model, route }) => model.id + "/" + route.op)).size).toBe(routes.length);
  for (const { model, route } of routes) {
    const base = route.endpoint.replace(/-(edit|frames|references|final)$/, "");
    expect(model.routes.some((r) => r.endpoint === base)).toBe(true);
  }
});

// Independent of the field maps: use the saved public list as the wire contract.
for (const { model, route } of routes) {
  it(`${route.endpoint} (${route.op}) builds only listed inputs at their limits`, () => {
    const spec = IMAGINEART_SPECS.find((s) => s.id === route.endpoint)!;
    const f = spec.fields;
    const images = f.image_url ? [url] : list(f.image_urls?.max_items ?? f.reference_image_urls?.max_items ?? 0);
    const inputs = {
      images, endImage: route.op === "flf2v" ? url : undefined,
      audio: f.audio_url && url, video: f.video_url && url,
      videos: list(f.reference_video_urls?.max_items ?? 0), audios: list(f.reference_audio_urls?.max_items ?? 0),
    };
    const params: GenInput = {
      aspectRatio: f.aspect_ratio?.values?.at(-1), resolution: f.resolution?.values?.at(-1),
      duration: f.duration?.max ?? Number(f.duration?.values?.at(-1) ?? 5),
      generateAudio: false, seed: 11, draftId: "draft_123",
      extra: { scale: "16", style: "mist", leak: "no", prompt: "no", "resolution.foo": true },
    };
    const prompt = "x".repeat(f.prompt?.max_length ?? 0);
    const plan = planGeneration({ modelId: model.id, feature: model.kind, op: route.op, inputs, prompt, params, prefer: "imagineart" }, getModel, getPreset);
    const payload = buildPayload(route.map!, { ...plan.params, ...inputs, prompt: plan.prompt, negativePrompt: "no" });
    for (const key of Object.keys(payload)) expect(f).toHaveProperty(key);
    for (const [k, field] of Object.entries(f)) {
      if (k === "end_image_url" && route.op === "i2v") continue;
      const v = payload[k];
      expect(v, k).toBeDefined();
      if (field.values) expect(field.values).toContain(v);
      if (field.kind === "string") expect(v).toBe(prompt);
      if (field.kind === "bool") expect(v).toBe(false);
      if (field.kind === "int") expect(v).toBe(field.max);
      if (field.kind === "url") expect(v).toBe(url);
      if (field.kind === "url_list") expect(v).toEqual(list(field.max_items!));
      if (field.kind === "draft") expect(v).toBe(params.draftId);
    }
    if (f.prompt && !f.prompt.required) expect(buildPayload(route.map!, { prompt: "" })).not.toHaveProperty("prompt");
    if (f.duration) {
      const bounds = f.duration.values ?? [f.duration.min, f.duration.max];
      expect(buildPayload(route.map!, { duration: 0 }).duration).toBe(bounds[0]);
      expect(buildPayload(route.map!, { duration: 100 }).duration).toBe(bounds.at(-1));
    }
    expect(plan.model.routes.every((r) => r.provider === "imagineart")).toBe(true);
    expect(estimateCost(plan.model, { ...plan.params, sourceDuration: 5, clipSeconds: undefined }, 1, plan.op)).toBeGreaterThan(0);
  });
}

it("uses the published provider, task, scale, duration and tier rates", () => {
  const m = (id: string) => imagineArtView(getModel(id)!, true);
  expect(estimateCost(m("imagineart-2.0"), {}, 1, "edit")).toBe(0.075);
  expect(estimateCost(m("imagineart-image-enhance"), { extra: { scale: "16" } })).toBe(0.24);
  expect(estimateCost(m("imagineart-frame-1.0"), {}, 1, "avatar")).toBeNull();
  expect(estimateCost(m("imagineart-frame-1.0"), { resolution: "480p", sourceDuration: 1.1 }, 1, "avatar")).toBe(0.036);
  expect(estimateCost(m("seedance-2-5"), { duration: 5, resolution: "720P", clipSeconds: 3 }, 1, "ref2v")).toBe(1.584);
  expect(estimateCost(m("kling-4.5"), { duration: 5 }, 1, "finalize")).toBe(0.585);
});

it("keeps provider limits separate", () => {
  const ask = { feature: "video", modelId: "seedance-2-0", prompt: "Wind", inputs: { videos: [url] } };
  const plan = (inputs: typeof ask.inputs & { images?: string[] }) => planGeneration({ ...ask, inputs, prefer: "imagineart" }, getModel, getPreset);
  expect(() => plan(ask.inputs)).toThrow(/picture/);
  expect(() => plan({ images: [url], videos: list(4) })).toThrow(/3/);
  expect(() => plan({ images: list(10), videos: [url] })).toThrow(/9/);
  expect(planGeneration({ ...ask, modelId: "nano-banana-pro", inputs: {}, prefer: "fal" }, getModel, getPreset).model.routes.some((r) => r.provider === "imagineart")).toBe(false);
});

it("does not discard an unsupported attachment or mix frames and references", () => {
  const req = { feature: "video", modelId: "wan-3", prompt: "Snow", prefer: "imagineart" as const };
  expect(() => planGeneration({ ...req, inputs: { images: [url], videos: [url] } }, getModel, getPreset)).toThrow(/reference videos/);
  expect(() => planGeneration({ ...req, op: "ref2v", inputs: { images: [url], endImage: url } }, getModel, getPreset)).toThrow(/end frame/);
  const ref = planGeneration({ ...req, op: "ref2v", inputs: { images: [url] } }, getModel, getPreset);
  expect(ref.model.routes.find((r) => r.op === ref.op)?.endpoint).toBe("wan-3.0-references");
});

it("checks measured media limits before submitting", () => {
  const req = { feature: "video", modelId: "imagineart-frame-1.0", inputs: { images: [url], audio: url } };
  for (const sourceDuration of [0.5, 61]) expect(() => planGeneration({ ...req, params: { sourceDuration } }, getModel, getPreset)).toThrow(/1 and 60/);
  const finish = { feature: "video", modelId: "kling-4.5", op: "finalize" as const, params: { draftId: "draft", duration: 46 } };
  expect(() => planGeneration(finish, getModel, getPreset)).toThrow(/3 and 45/);
});
