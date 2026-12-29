import { storedPath } from "@/lib/share";
import type { TrimRange } from "@/lib/trim-range";

export type Point = { x: number; y: number };
export type Stroke = { width: number; points: Point[] };
export type Change = "light" | "pan" | "push" | "mono" | "replace";
export type Layer = TrimRange & {
  id: string;
  type: Change;
  amount: number;
  mask: Stroke[];
  replacement?: string;
  muted?: boolean;
};
export type Room = {
  range: TrimRange;
  layers: Layer[];
  cuts: number[];
};
export const tools: Record<Change, string> = {
  light: "Exposure", pan: "Pan", push: "Zoom", mono: "Black and white", replace: "Insert result",
};
export const handoffs = [
  ["Person", "/genjutsu?mode=character", 2, 30],
  ["Object", "/genjutsu?mode=swap", 2, 30],
  ["Background", "/genjutsu?mode=restyle", 2, 30],
  ["Reframe", "/reframe", 2, 45],
  ["Edit with words", "/video-edit", 2, 45],
  ["Lighting", "/video-tools/relight", 2, 45],
  ["Upscale", "/upscale/video", 1, 600],
  ["Smoother motion", "/upscale/fps", 1, 600],
] as const;

export function localVideo(url?: string): url is string {
  if (typeof url !== "string" || url.length > 320) return false;
  const path = storedPath(url);
  return !!path && url === "/api/files/" + path;
}

export const activeAt = (layer: Layer, t: number) => !layer.muted && t >= layer.startTime && t < layer.endTime;
export const progress = (layer: Layer, t: number) => Math.max(0, Math.min(1, (t - layer.startTime) / (layer.endTime - layer.startTime)));

export function shots(duration: number, cuts: number[]): TrimRange[] {
  const total = Math.round(duration * 100) / 100;
  const edges = [0];
  for (const t of [...cuts].sort((a, b) => a - b)) {
    const edge = Math.round(t * 100) / 100;
    if (edge >= edges[edges.length - 1] + 0.5 && edge <= total - 0.5) edges.push(edge);
  }
  return edges.map((startTime, i) => ({ startTime, endTime: edges[i + 1] ?? total }));
}

export function parseRoom(value: unknown, duration: number): Room | null {
  const validRange = (r: TrimRange) => r && Number.isFinite(r.startTime) && Number.isFinite(r.endTime)
    && r.startTime >= 0 && r.endTime - r.startTime >= 0.49 && r.endTime <= duration + 0.01;
  const validPoint = (p: Point) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  const draft = value as Room;
  if (!draft || !validRange(draft.range) || !Array.isArray(draft.cuts) || draft.cuts.length > 1200 ||
      draft.cuts.some((c) => !Number.isFinite(c) || c < 0 || c > duration) ||
      !Array.isArray(draft.layers) || draft.layers.length > 24) return null;
  const ids = new Set<string>();
  for (const l of draft.layers) {
    if (!validRange(l) || typeof l.id !== "string" || !/^[\w-]{1,60}$/.test(l.id) || ids.has(l.id) ||
        typeof l.type !== "string" || !Object.hasOwn(tools, l.type) || !Number.isFinite(l.amount) || Math.abs(l.amount) > 100 ||
        (l.muted !== undefined && typeof l.muted !== "boolean") ||
        (l.type === "replace" ? !localVideo(l.replacement) : l.replacement !== undefined) ||
        !Array.isArray(l.mask) || l.mask.length > 24 ||
        l.mask.some((s) => !s || !Number.isFinite(s.width) || s.width < 1 || s.width > 50 || !Array.isArray(s.points) ||
          !s.points.length || s.points.length > 256 || !s.points.every(validPoint))) return null;
    ids.add(l.id);
  }
  return draft;
}
