import { SOUL_MODEL_IDS } from "@/lib/catalog/soul-cards";
import { startPath } from "@/lib/launch-draft";

export const frames = ["21:9", "16:9", "9:16", "4:3", "3:4", "1:1", "3:2", "2:3"] as const;

export function filmDraft(prompt: string, shape: string, image?: string) {
  const text = prompt.trim();
  if (!text || text.length > 1600) throw new Error("Describe your shot in 1 to 1,600 characters.");
  // The film model takes text only. The image editor keeps the supplied picture.
  if (image !== undefined) return startPath({ mode: "edit", id: "oss-qwen-edit", image, prompt: text });
  if (!frames.some((ratio) => shape === ratio)) throw new Error("Choose one of the listed frame sizes.");
  return "/image?" + new URLSearchParams({ model: SOUL_MODEL_IDS.cinema, aspect: shape, prompt: text });
}
