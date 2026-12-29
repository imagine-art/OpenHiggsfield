import { DEFAULT_ASPECT, PHOTODUMP_ASPECTS } from "@/lib/catalog/packs";
import { draftId, draftImage } from "@/components/fashion/draft";

export const PHOTO_DRAFT = "fuobe:kept:photo-set";
export type PackTab = "all" | "photodump" | "instadump" | "mine";
export interface SetDraft {
  tab: PackTab;
  query: string;
  step: number;
  packId?: string;
  batchId?: string;
  subject: "selfie" | "character";
  selfie?: string;
  elementId?: string;
  aspect: string;
  model?: string;
}

export function readSetDraft(value: unknown): SetDraft | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<SetDraft>;
  const tab = v.tab === "photodump" || v.tab === "instadump" || v.tab === "mine" ? v.tab : "all";
  const packId = draftId(v.packId);
  const batchId = draftId(v.batchId);
  return {
    tab, packId, batchId,
    query: typeof v.query === "string" ? v.query.slice(0, 160) : "",
    step: v.step === 2 && batchId ? 2 : v.step === 1 && packId ? 1 : 0,
    subject: v.subject === "character" ? "character" : "selfie",
    selfie: draftImage(v.selfie),
    elementId: draftId(v.elementId),
    aspect: v.aspect && PHOTODUMP_ASPECTS.includes(v.aspect) ? v.aspect : DEFAULT_ASPECT,
    model: draftId(v.model),
  };
}
