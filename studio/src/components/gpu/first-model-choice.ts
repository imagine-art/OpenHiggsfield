import type { ReadinessView } from "@/hooks/use-gpu";
import { FIRST_PICTURE_MODELS, isAutomaticModel, modelOrder, type FirstModel } from "@/lib/ai-setup/starter";
import type { StatusInfo } from "@/lib/api";
import { connectedEngines } from "@/lib/connections";
import { placeholdersOn } from "@/lib/demo-mode";
import type { BadgeMap } from "@/lib/gpu/types";
import { offered, type AccessSummary } from "@/lib/model-access";
import type { PagePlace } from "@/lib/page-place";

/** Connecting the default local engine sets onboarded even on a brand-new install. */
export function showFirstModel(status: StatusInfo, place: PagePlace | null, owner: boolean, historySize?: number) {
  return historySize === 0 && canChooseLocalModel(status, place, owner);
}

/** Returning creators can open the same installer on demand, without repeating onboarding. */
export function canChooseLocalModel(status: StatusInfo, place: PagePlace | null, owner: boolean) {
  if (!owner || place !== "here" || status.engineMode === "cloud" || placeholdersOn(status.demoMode)) return false;
  if (status.viewer || status.pool || status.ownerPlace || status.ownerGpu || (status.remote && status.remote.state !== "none")) return false;
  const engines = connectedEngines(status);
  return !engines.cloud && (!status.onboarded || engines.open);
}

const TURBO = "oss-z-image-turbo";

export const MODEL_TERMS: Record<FirstModel, string> = {
  [TURBO]: "Apache-2.0",
  "oss-flux1-schnell": "Apache-2.0",
  "oss-sdxl": "OpenRAIL++ · Use restrictions",
  "oss-krea2-turbo": "Community licence · Use restrictions",
};

export interface ModelOption {
  model: FirstModel;
  action: "open" | "install" | "review" | "memory" | "unsupported";
  gbTenths: number;
  firstRunDownload: boolean;
}

/** Only trust the exact text-to-image badge from this check. No fallback to an edit or video route. */
export function modelOptions(view?: ReadinessView, badges?: BadgeMap, access?: AccessSummary): ModelOption[] | undefined {
  if (!view?.connected || view.target !== "install" || !view.report || view.problem || view.stale) return;
  if (!badges?.connected || badges.off || badges.checkedAt !== view.report.checkedAt) return;
  const { gpu, ramGb, vramGb } = view.report.summary;
  const shared = /\b(apple|mps)\b/i.test(gpu ?? "") ? ramGb ?? 0 : 0;
  const memory = Math.max(shared, vramGb ?? badges.vramGb ?? 0);
  const fits = modelOrder(memory || undefined);
  const choices: ModelOption[] = [];
  for (const model of FIRST_PICTURE_MODELS) {
    if (!offered(access, model, "open")) continue;
    const badge = badges.models[model + "#t2i"];
    if (!badge) continue;
    const [state, , gbTenths, flags] = badge;
    let action: ModelOption["action"] = "review";
    if (state === "u") action = "unsupported";
    else if (state === "g" || (isAutomaticModel(model) && !fits.includes(model))) action = "memory";
    else if (state === "r") action = "open";
    else if (model === TURBO && memory > 0 && gbTenths > 0 && !(flags & 2)) action = "install";
    choices.push({ model, action, gbTenths, firstRunDownload: !!(flags & 2) });
  }
  return choices;
}

/** Prefer an installed, unrestricted model without extra first-run downloads. */
export function bestFirstModel(choices: ModelOption[]) {
  return choices.find(({ model, action, firstRunDownload }) =>
    isAutomaticModel(model) && action === "open" && !firstRunDownload
  ) ?? choices.find((choice) => choice.action === "install");
}
