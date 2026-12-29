import type { BadgeMap } from "@/lib/gpu/types";
import { offered, type AccessSummary } from "@/lib/model-access";

/** Manual choices include models with use restrictions. Automatic setup uses only the Apache-2.0 allowlist. */
export const FIRST_PICTURE_MODELS = ["oss-z-image-turbo", "oss-krea2-turbo", "oss-sdxl", "oss-flux1-schnell"] as const;
export type FirstModel = (typeof FIRST_PICTURE_MODELS)[number];

export const isFirstModel = (v: unknown): v is FirstModel => typeof v === "string" && (FIRST_PICTURE_MODELS as readonly string[]).includes(v);

/** Their names, as the panel and the status say them (a fixed table: nothing from the person's ComfyUI). */
export const FIRST_MODEL_NAME: Record<FirstModel, string> = {
  "oss-z-image-turbo": "Z-Image Turbo",
  "oss-krea2-turbo": "Krea 2 Turbo",
  "oss-sdxl": "SDXL",
  "oss-flux1-schnell": "FLUX.1 schnell",
};

export const starterSize = (tenths: number) => `${(tenths / 10).toFixed(1)} GB`;

export const AUTOMATIC_MODELS = ["oss-z-image-turbo", "oss-flux1-schnell"] as const satisfies readonly FirstModel[];
type AutomaticModel = (typeof AUTOMATIC_MODELS)[number];

export function isAutomaticModel(model: FirstModel): model is AutomaticModel {
  return AUTOMATIC_MODELS.some((candidate) => candidate === model);
}

/** Minimum memory for the default graphs in workflows/comfyui/manifest.json. */
const REQUIRED_GB: Record<AutomaticModel, number> = { "oss-z-image-turbo": 12, "oss-flux1-schnell": 24 };
export function modelOrder(vramGb?: number) {
  return AUTOMATIC_MODELS.filter((model) => vramGb === undefined || vramGb >= REQUIRED_GB[model]);
}

/** Only offer a model from the same check as the visible report. Prefer an installed model,
 * then the smallest measured single download. The AI guide has its own quality-first order. */
export function localStarter(badges: BadgeMap | undefined, checkedAt: number, access?: AccessSummary) {
  if (!badges?.connected || badges.off || badges.checkedAt !== checkedAt) return;
  let download: { model: FirstModel; gbTenths: number } | undefined;
  for (const model of modelOrder(badges.vramGb)) {
    if (!offered(access, model, "open")) continue;
    const badge = badges.models[model + "#t2i"];
    if (!badge || (badge[3] & 2)) continue;
    const [state, steps, gbTenths] = badge;
    if (state === "r") return { model, gbTenths: 0 };
    if (state === "a" && badges.vramGb && steps === 1 && gbTenths > 0 && (!download || gbTenths < download.gbTenths)) {
      download = { model, gbTenths };
    }
  }
  return download;
}
