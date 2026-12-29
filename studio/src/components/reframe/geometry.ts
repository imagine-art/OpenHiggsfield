export const SHAPES = {
  "9:16": [720, 1280],
  "16:9": [1280, 720],
  "1:1": [960, 960],
  "4:5": [864, 1080],
  "3:4": [810, 1080],
  "4:3": [1080, 810],
} as const;
export type Shape = keyof typeof SHAPES;
export type Framing = { ratio: Shape; mode: "crop" | "fit"; position: number };
export type LocalDraft = Framing & { source: string };
export const initial: LocalDraft = { source: "", ratio: "9:16", mode: "crop", position: 50 };
export const localVideo = (url: unknown): url is string => typeof url === "string" && url.length <= 600 &&
  /^\/api\/files\/(?:uploads|outputs)\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:mp4|mov|m4v|webm)$/i.test(url);

export function restoreReframe(value: unknown): LocalDraft | null {
  if (!value || typeof value !== "object") return null;
  const { source, ratio, mode, position } = value as Record<string, unknown>;
  if (source !== "" && !localVideo(source)) return null;
  if (typeof ratio !== "string" || !Object.hasOwn(SHAPES, ratio) || (mode !== "crop" && mode !== "fit")) return null;
  if (typeof position !== "number" || !Number.isInteger(position) || position < 0 || position > 100) return null;
  return { source, ratio: ratio as Shape, mode, position };
}

// Scale uniformly. The percentage moves the surplus or missing space to either side, as in CSS object-position.
export function placeVideo(sw: number, sh: number, framing: Framing) {
  if (![sw, sh].every((v) => Number.isFinite(v) && v > 0)) throw new Error("This clip has no video dimensions.");
  const [width, height] = SHAPES[framing.ratio];
  const scale = (framing.mode === "crop" ? Math.max : Math.min)(width / sw, height / sh);
  const w = sw * scale, h = sh * scale, amount = framing.position / 100;
  const x = width - w, y = height - h;
  return { width, height, w, h, left: x * amount, top: y * amount, axis: Math.abs(x) > 0.001 ? "horizontal" : Math.abs(y) > 0.001 ? "vertical" : null };
}

export const maxSeconds = 60;
export const maxBytes = 96 * 1024 * 1024;
export function checkDuration(value: number) {
  if (!Number.isFinite(value) || value < 0.1 || value > maxSeconds) throw new Error("Choose a clip between 0.1 and 60 seconds long.");
}
