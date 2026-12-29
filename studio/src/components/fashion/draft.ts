import { FASHION_START, FASHION_STEPS, getTemplate, type FashionState } from "@/lib/catalog/packs";
import { storedPath } from "@/lib/share";

export const draftId = (value: unknown) => typeof value === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(value) ? value : undefined;
export const draftImage = (value: unknown) => typeof value === "string" && value.length < 512 && storedPath(value) && value === "/api/files/" + storedPath(value) ? value : undefined;
const ids = (value: unknown) => Array.isArray(value) ? value.map(draftId).filter((s): s is string => !!s).slice(0, 200) : [];

/** Restore only complete uploads and reachable steps. Pending server jobs remain linked by ID. */
export function restoreShoot(raw: unknown): FashionState {
  if (!raw || typeof raw !== "object") return FASHION_START;
  const v = raw as Partial<FashionState>;
  const templateId = draftId(v.templateId);
  if (!templateId || !getTemplate(templateId)) return FASHION_START;
  const elementId = draftId(v.elementId);
  const baseIds = elementId ? ids(v.baseIds) : [];
  const base = baseIds.length ? draftImage(v.base) : undefined;
  const outfitIds = base ? ids(v.outfitIds) : [];
  const outfit = outfitIds.length ? draftImage(v.outfit) : undefined;
  const photosetBatch = outfit ? draftId(v.photosetBatch) : undefined;
  const url = v.garment?.uploading ? undefined : draftImage(v.garment?.url);
  const max = photosetBatch ? 4 : base ? 3 : baseIds.length ? 2 : 1;
  const step = FASHION_STEPS[Math.min(max, Math.max(0, FASHION_STEPS.indexOf(v.step ?? "template")))];
  return {
    step, templateId, elementId, baseIds, base, outfitIds, outfit, photosetBatch,
    garment: url ? { url, uploading: false } : undefined,
  };
}
