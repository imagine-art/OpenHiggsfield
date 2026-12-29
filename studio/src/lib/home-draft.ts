import { filesKey } from "./studio-memory";

// This prefix is cleared by viewer-storage when the person using this tab changes.
export const HOME_DRAFT = "fuobe:kept:home";
const modes = ["image", "video", "edit", "live"] as const;
export type HomeDraft = { mode: (typeof modes)[number]; prompt: string };

export function parseHomeDraft(value: unknown): HomeDraft | null {
  if (!value || typeof value !== "object" || !("mode" in value) || !("prompt" in value)) return null;
  const mode = modes.find(id => id === value.mode);
  if (!mode || typeof value.prompt !== "string" || value.prompt.length > 100_000) return null;
  return { mode, prompt: value.prompt };
}

/** Never clear files kept by the standalone studios or send a stored request. */
export function resetHomeDraft(clear: (key: string) => void) {
  clear(HOME_DRAFT);
  clear("fuobe:draft:/");
  for (const mode of modes) if (mode !== "live") clear(filesKey("/", mode));
}
