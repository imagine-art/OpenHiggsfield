import { MOODBOARD_LIMITS } from "./logic";

export const BOARD_DRAFT_KEY = "fuobe:kept:moodboard";
export type BoardDraft = { name: string; images: string[]; ordered: boolean };

// Browser-only drafts keep Library links. Uploads in progress and provider settings are intentionally left out.
export function parseBoardDraft(input: unknown): BoardDraft | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const name = typeof value.name === "string" ? value.name.slice(0, MOODBOARD_LIMITS.nameMax) : "";
  const links = Array.isArray(value.images) ? value.images : [];
  const allowed = /^\/api\/files\/(?:uploads|outputs)\/\d{4}-\d{2}-\d{2}\/[\w-]{1,80}\.[a-z\d]{1,8}$/i;
  const images = [...new Set(links.filter((url): url is string => typeof url === "string" && allowed.test(url)))].slice(0, MOODBOARD_LIMITS.max);
  return images.length || name.trim() ? { name, images, ordered: value.ordered === true } : null;
}

export function moveReference<T>(list: T[], from: number, to: number): T[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list;
  const moved = list.slice();
  moved.splice(to, 0, moved.splice(from, 1)[0]);
  return moved;
}
