/**
 * "Make your first picture": the end of "Set it up with my AI". A small, fast picture model made on the person's own
 * GPU, from a prompt that holds only what the picture shows. Pure (the catalog is data).
 */
import { getModel } from "@/lib/catalog";
import type { GenerationRequest } from "@/lib/catalog/types";
import type { BadgeMap, FixPlan } from "@/lib/gpu/types";
import { offered, type AccessSummary } from "@/lib/model-access";
import { modelOrder, type FirstModel } from "./starter";

export { FIRST_PICTURE_MODELS, FIRST_MODEL_NAME, isFirstModel, modelOrder, type FirstModel } from "./starter";

/** Its workflow in workflows/comfyui (the files the guide lists for the download). */
export const FIRST_MODEL_WORKFLOW: Record<FirstModel, string> = {
  "oss-z-image-turbo": "z-image-turbo-t2i",
  "oss-krea2-turbo": "krea2-turbo-t2i",
  "oss-sdxl": "sdxl-t2i",
  "oss-flux1-schnell": "flux1-schnell-t2i",
};

/** The graphics memory each needs, as the guide says it. */
export const FIRST_MODEL_FITS: Record<FirstModel, string> = {
  "oss-z-image-turbo": "for a GPU with 12 GB or more",
  "oss-krea2-turbo": "for a GPU with 20 GB or more",
  "oss-sdxl": "for a GPU with 8 GB or more",
  "oss-flux1-schnell": "for a GPU with 24 GB or more",
};

export const FIRST_PICTURE_PROMPT =
  "Editorial fashion portrait of a model in a sculpted ivory wool coat, soft window light, warm stone studio backdrop, 85mm lens, crisp fabric detail, calm confident expression";

/** What the person's ComfyUI has for a first picture, from the readiness badges (useGpuBadges). */
export type FirstModelState =
  | { state: "checking" }
  | { state: "ready"; model: FirstModel }
  /** Downloading the missing files makes it ready. */
  | { state: "download"; model: FirstModel; gbTenths: number }
  /** None of them can run here yet. `why`: the GPU is too small for each, or one needs more than a download (an update). */
  | { state: "none"; why: "small" | "setup" };

type StarterBadges = Pick<BadgeMap, "connected" | "models" | "vramGb" | "off">;
type StarterPlan = Pick<FixPlan, "ref" | "steps" | "downloadBytes">;

/** ComfyUI lists each file as a separate step. Check what a multi-step badge actually needs. */
export function starterPlanRef(badges?: StarterBadges, access?: AccessSummary) {
  if (!badges?.connected || badges.off || !badges.vramGb) return null;
  for (const model of modelOrder(badges.vramGb)) {
    if (!offered(access, model, "open")) continue;
    const b = badges.models[model + "#t2i"];
    if (b && b[0] === "s" && b[2] > 0 && !(b[3] & 2)) return `model:${model}#t2i`;
  }
  return null;
}

export function firstModelOf(badges?: StarterBadges, access?: AccessSummary, plan?: StarterPlan): FirstModelState {
  if (!badges?.connected || badges.off || !Object.keys(badges.models).length) return { state: "checking" };
  const badge = (m: FirstModel) => badges.models[`${m}#t2i`];
  const order = modelOrder(badges.vramGb).filter((model) => offered(access, model, "open"));
  const ready = order.find((m) => {
    const b = badge(m);
    return b && b[0] === "r" && !(b[3] & 2);
  });
  if (ready) return { state: "ready", model: ready };
  const near = badges.vramGb && order.find((m) => {
    const b = badge(m);
    if (!b || b[2] <= 0 || b[3] & 2) return false;
    if (b[0] === "a" && b[1] === 1) return true;
    return b[0] === "s" && plan?.ref === `model:${m}#t2i` && b[1] === plan.steps.length &&
      Math.round(plan.downloadBytes / 1e8) === b[2] &&
      plan.steps.every((step) => step.kind === "model" && step.download?.url?.startsWith("https://") && !step.download.page);
  });
  if (near) return { state: "download", model: near, gbTenths: badge(near)![2] };
  return { state: "none", why: order.some((m) => badge(m) && badge(m)![0] !== "g") ? "setup" : "small" };
}

/** The finish's frame: a portrait, when the model makes one. */
export const FIRST_PICTURE_ASPECT = "4:5";

/** The run: one portrait picture at the model's smallest size, its own defaults, on the person's GPU. */
export function firstPictureRequest(modelId: FirstModel): GenerationRequest {
  const model = getModel(modelId);
  const smallest = model?.options?.resolutions?.[0];
  const portrait = model?.options?.aspectRatios?.includes(FIRST_PICTURE_ASPECT);
  return {
    feature: "image",
    modelId,
    op: "t2i",
    prompt: FIRST_PICTURE_PROMPT,
    engine: "open",
    params: { ...(model?.defaults ?? {}), numOutputs: 1, ...(portrait && { aspectRatio: FIRST_PICTURE_ASPECT }), ...(smallest && { resolution: smallest }) },
  };
}

/** Where "Keep creating" goes: the Image studio, with the same model and words. */
export const keepCreatingHref = (modelId: FirstModel) => `/image?model=${encodeURIComponent(modelId)}&prompt=${encodeURIComponent(FIRST_PICTURE_PROMPT)}`;
