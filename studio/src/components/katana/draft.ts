import type { SlotValue } from "@/components/studio/media-slot";
import { KATANA_LIMITS, MOTION_MODELS } from "@/lib/av/katana";
import { storedPath } from "@/lib/share";

type Attachment = Pick<SlotValue, "ref" | "name">;
export type KatanaDraft = {
  reference: Attachment | null;
  photos: Attachment[];
  instructions: string;
  mode: "fixed" | "scenes";
  length: number | null;
  cuts: number[] | null;
  modelId?: string;
  keepAudio: boolean;
};

export function storedAttachment(value: SlotValue | null): Attachment | null {
  if (!value || value.uploading || value.held || typeof value.ref !== "string" || value.ref.length > 320) return null;
  const path = storedPath(value.ref);
  return path && value.ref === "/api/files/" + path ? {
    ref: value.ref, name: typeof value.name === "string" ? value.name.slice(0, 150) : undefined,
  } : null;
}

export function readKatanaDraft(value: unknown): KatanaDraft | null {
  const v = value as KatanaDraft;
  if (!v || typeof v.instructions !== "string" || v.instructions.length > KATANA_LIMITS.maxInstructions ||
      !Array.isArray(v.photos) || v.photos.length > KATANA_LIMITS.maxPhotos ||
      (v.mode !== "fixed" && v.mode !== "scenes") || typeof v.keepAudio !== "boolean" ||
      (v.length !== null && (!Number.isFinite(v.length) || v.length <= 0 || v.length > KATANA_LIMITS.maxReference))) return null;
  const reference = storedAttachment(v.reference as SlotValue);
  if (v.reference && !reference) return null;
  const photos: Attachment[] = [];
  for (const photo of v.photos) {
    const saved = storedAttachment(photo as SlotValue);
    if (!saved) return null;
    photos.push(saved);
  }
  const cuts = v.cuts;
  if (cuts !== null && (!Array.isArray(cuts) || !reference || cuts.length > 180 ||
    cuts.some((t, i) => !Number.isFinite(t) || t <= 0 || t >= KATANA_LIMITS.maxReference || (i > 0 && t <= cuts[i - 1])))) return null;
  const modelId = [...MOTION_MODELS.open, ...MOTION_MODELS.cloud].find((x) => x.id === v.modelId)?.id;
  return { reference, photos, instructions: v.instructions, mode: cuts ? v.mode : "fixed", length: v.length, cuts, modelId, keepAudio: v.keepAudio };
}
