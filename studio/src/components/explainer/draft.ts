import { z } from "zod";
import { EXPLAINER_DURATIONS, EXPLAINER_STYLE_IDS, type EpisodeSettings, type EstimateResult } from "@/lib/catalog/faceless";

export const EXPLAINER_DRAFT = "fuobe:kept:explainer-settings";
const preferences = z.object({
  duration: z.string().refine((v) => EXPLAINER_DURATIONS.some((d) => String(d.value) === v)),
  manual: z.string().regex(/^\d{0,3}$/),
  review: z.boolean(),
  styleId: z.string().refine((v) => EXPLAINER_STYLE_IDS.some((id) => id === v)),
  aspect: z.enum(["16:9", "9:16"]),
  animation: z.enum(["animated", "frames"]),
  subtitles: z.boolean(),
  music: z.boolean(),
});
export type ExplainerDraft = z.infer<typeof preferences>;

/** Creative settings only. Don't keep source documents, voice samples or engine choices. */
export function readExplainerDraft(v: unknown): ExplainerDraft | null {
  const result = preferences.safeParse(v);
  return result.success ? result.data : null;
}

/** A review saves the script without narration. Only a confirmed demo can render without an open voice sample. */
export function explainerVoiceError(
  review: boolean,
  settings: Pick<EpisodeSettings, "engine" | "voice">,
  estimate?: Pick<EstimateResult, "demo" | "error">,
): string | undefined {
  if (review || settings.engine !== "open" || settings.voice?.kind === "sample") return;
  if (estimate?.error) return estimate.error;
  if (!estimate?.demo) return "Add a narrator voice before rendering, or turn on Review the script first in More settings.";
}
