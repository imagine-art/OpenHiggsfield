import { keptText } from "@/lib/kept-draft";
import { ANIMATION_STYLES, CF_LENGTH_VALUES, getPreset, MAX_EPISODES, MAX_PROMPT, type AnimationStyleId } from "@/lib/catalog/content-factory";
import { GENRES, type EpisodeAspect, type FacelessGenre } from "@/lib/catalog/faceless";
import { storageClaimed } from "@/lib/viewer-storage";

/** Keep the choices needed to resume an unmade series. Never persist a voice sample or an engine credential here. */
export interface ContentFactoryDraft {
  prompt: string;
  length: number;
  episodes: number;
  presetId?: string;
  genre?: FacelessGenre;
  aspect?: EpisodeAspect;
  animation?: AnimationStyleId;
  review?: boolean;
  seriesId?: string;
}

export const CONTENT_FACTORY_DRAFT_KEY = "fuobe:kept:content-factory";
export const SERIES_REFERENCE_KEY = "fuobe.studioMemory.content-factory.reference";
export const CF_START = { length: 30, episodes: 1 } as const;
export const DEFAULT_PRESET = "what-if";

export function seriesReference(value: unknown): string | null {
  return typeof value === "string" && /^[a-z0-9_-]{1,100}$/i.test(value) ? value : null;
}

export function readReference(): string | null {
  if (!storageClaimed()) return null;
  try {
    return seriesReference(localStorage.getItem(SERIES_REFERENCE_KEY));
  } catch {
    return null;
  }
}

export function writeReference(id: string | null) {
  if (!storageClaimed()) return;
  try {
    if (!id) localStorage.removeItem(SERIES_REFERENCE_KEY);
    else if (seriesReference(id)) localStorage.setItem(SERIES_REFERENCE_KEY, id);
  } catch {}
}

export function contentFactoryDraftEmpty(d: ContentFactoryDraft) {
  return !d.prompt.trim() && d.length === CF_START.length && d.episodes === CF_START.episodes &&
    !d.seriesId && !d.review && (!d.presetId || d.presetId === DEFAULT_PRESET) &&
    (!d.aspect || d.aspect === "9:16") && (!d.genre || d.genre === "storytelling") &&
    (!d.animation || d.animation === "fully-animated");
}

/** Older drafts have just the first three fields. Only restore choices offered by the composer. */
export function parseContentFactoryDraft(v: unknown): ContentFactoryDraft | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const n = typeof o.episodes === "number" && Number.isInteger(o.episodes) ? o.episodes : CF_START.episodes;
  const d: ContentFactoryDraft = {
    prompt: keptText(o.prompt, MAX_PROMPT),
    length: typeof o.length === "number" && CF_LENGTH_VALUES.includes(o.length) ? o.length : CF_START.length,
    episodes: Math.max(1, Math.min(MAX_EPISODES, n)),
  };
  const genre = GENRES.find((g) => g.id === o.genre);
  const animation = ANIMATION_STYLES.find((a) => a.id === o.animation);
  const id = seriesReference(o.seriesId);
  if (id) d.seriesId = id;
  if (typeof o.presetId === "string" && getPreset(o.presetId)) d.presetId = o.presetId;
  if (genre) d.genre = genre.id;
  if (animation) d.animation = animation.id;
  if (o.aspect === "16:9" || o.aspect === "9:16") d.aspect = o.aspect;
  if (typeof o.review === "boolean") d.review = o.review;
  return contentFactoryDraftEmpty(d) ? null : d;
}
