import { expect, it } from "vitest";
import { getModel, getPreset } from "@/lib/catalog";
import { defaultModelForNode, describeNode } from "@/lib/catalog/canvas";
import { planCinema } from "@/lib/catalog/cinema";
import { imagineArtView } from "@/lib/catalog/engines";
import { planGeneration } from "@/lib/catalog/plan";
import { withRecipe } from "@/lib/catalog/preset-recipes";
import { presetFallback } from "@/lib/composer";
import { openReferenceMode } from "@/lib/h3-references";
import { studioCatalog } from "@/lib/studio-catalog";
import { appStudio, EDIT_STUDIO, IMAGE_STUDIO, LIPSYNC_STUDIO, UPSCALE_STUDIO, VIDEO_STUDIO, VIDEO_UPSCALE_STUDIO } from "@/lib/studios";
import { billingKeys, needsKey, startingModel, usesImagineArt, type KeyStatus } from "@/lib/your-keys";

const owner = { providers: { imagineart: { configured: true } }, cloudProvider: "auto" };
const account: KeyStatus = { viewer: { kind: "account", keys: ["imagineart"] } };

it("uses only the viewer's keys and respects an explicit choice", () => {
  const both = { ...owner, providers: { ...owner.providers, fal: { configured: true } } };
  expect(billingKeys(both, getModel("nano-banana-pro"))).toEqual(["fal", "imagineart"]);
  expect(billingKeys({ ...both, cloudProvider: "imagineart" }, getModel("nano-banana-pro"))).toEqual(["imagineart"]);
  expect(usesImagineArt({ ...owner, ...account, providers: { fal: { configured: true } } })).toBe(true);
  expect(usesImagineArt({ ...owner, cloudProvider: "fal" })).toBe(false);
  expect(usesImagineArt({ ...owner, viewer: { kind: "guest" } })).toBe(false);
  expect(usesImagineArt({ viewer: { kind: "account", keys: ["imagineart"], runKey: "replicate" } })).toBe(false);
});

it.each([owner, account])("starts studios on a matching task for %j", (status) => {
  for (const studio of [IMAGE_STUDIO, EDIT_STUDIO, VIDEO_STUDIO, LIPSYNC_STUDIO, UPSCALE_STUDIO, VIDEO_UPSCALE_STUDIO]) {
    const models = studioCatalog(studio).models.filter((m) => m.kind === studio.kind && m.engine === "cloud");
    const id = startingModel(studio.defaultModels.cloud, models, status)!;
    const selected = imagineArtView(models.find((m) => m.id === id)!, usesImagineArt(status));
    expect(selected.routes.some((r) => r.provider === "imagineart" && studio.ops.includes(r.op)), studio.title).toBe(true);
  }
});

it("previews ImagineArt movies, stills and reference clips in Cinema", () => {
  const settings = { camera: "35mm-film", lens: "anamorphic", focal: "50mm" };
  const ctx = { cloudAllowed: true, imagineart: true };
  for (const mode of ["image", "video"] as const) {
    const plan = planCinema({ mode, engine: "cloud", action: "generate", settings, prompt: "Rain" }, ctx);
    expect(plan.blocker).toBeUndefined();
    expect(plan.model.routes[0].provider).toBe("imagineart");
    expect(plan.steps[0].request.prefer).toBe("imagineart");
    expect(plan.costUsd).toBeGreaterThan(0);
  }
  const refs = planCinema({ mode: "video", engine: "cloud", action: "generate", settings, prompt: "Trees", videos: ["clip"], audios: ["voice"] }, ctx);
  expect(refs.steps[0].request).toMatchObject({ op: "ref2v", inputs: { videos: ["clip"], audios: ["voice"] } });
  expect(openReferenceMode(refs.model)).toEqual({ images: 10, videos: 10, audios: 10 });
});

it("starts Canvas nodes on a supported model and quotes its route", () => {
  for (const mediaKind of ["image", "video"] as const) {
    const node = { id: "make", type: "model" as const, position: { x: 0, y: 0 }, data: { mediaKind, prompt: "Rain" } };
    const model = defaultModelForNode(node, "cloud", true)!;
    const n = { ...node, data: { ...node.data, modelId: model.id } };
    const d = describeNode({ nodes: [n], edges: [] }, n, { imagineart: true });
    expect(d.error).toBeUndefined();
    expect(d.plan?.model.routes[0].provider).toBe("imagineart");
    expect(d.costUsd).toBeGreaterThan(0);
    expect(defaultModelForNode({ type: "upscale", data: { mediaKind } }, "cloud", true)?.routes[0].provider).toBe("imagineart");
  }
});

it.each(["app-upscale", "app-talking-photo", "app-age-shift"])("offers a compatible route for %s", (id) => {
  const p = getPreset(id)!;
  const has = (id: string) => !!getModel(id);
  const studio = withRecipe(appStudio(p), has);
  const runs = (id: string) => !needsKey(getModel(id), account);
  const modelId = presetFallback(p, "cloud", studio.defaultModels.cloud, has, runs)?.modelId ?? studio.defaultModels.cloud;
  expect(studioCatalog(studio).models.some((m) => m.id === modelId)).toBe(true);
  const plan = planGeneration({ feature: studio.feature, modelId, presetId: id, prefer: "imagineart", inputs: { images: ["photo"], ...(id === "app-talking-photo" && { audio: "voice" }) } }, getModel, getPreset);
  expect(plan.model.routes.find((r) => r.op === plan.op)?.provider).toBe("imagineart");
});
