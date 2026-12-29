import { z } from "zod";
import { storedPath } from "@/lib/share";
import { SHORTS } from "@/lib/catalog/shorts";

export const looks = [
  { name: "Midnight ink", preset: "shorts-cobalt-panels", ink: ["101831", "313d72", "798ac5", "fcd4d5", "ffefef"], words: "Cool indigo shadows and sharp crimson silhouettes, hand-painted animation cels." },
  { name: "Sunlit paper", preset: "shorts-watercolor", ink: ["272043", "9c5050", "cf8a57", "fcd389", "fffbe1"], words: "Warm orange shadows, cream paper, ink contours and clean shapes." },
  { name: "Newsprint", preset: "shorts-pencil-sketch", ink: ["1a1722", "4a4650", "8f8890", "c7bec2", "faf6ea"], words: "Black ink and grey wash with a stippled print texture." },
  { name: "Night market", preset: "shorts-impact-ink", ink: ["101121", "265570", "729e96", "f9819b", "fff2bf"], words: "Electric teal and pink against deep blue, hard edges and a broad rim light." },
] as const;
const url = z.string().max(400).refine((s) => {
  const path = storedPath(s);
  return !!path && s === "/api/files/" + path;
});
export const maxLength = 44;
const plan = z.object({
  video: url.nullable(),
  result: url.optional(),
  range: z.object({ startTime: z.number().min(0), endTime: z.number().max(86400) }).refine((r) =>
    r.endTime - r.startTime >= 0.49 && r.endTime - r.startTime <= maxLength + 0.001).nullable(),
  references: z.array(url).max(SHORTS.maxReferences),
  sound: z.union([z.literal("original"), z.literal("silent"), url]),
  look: z.number().int().min(0).max(looks.length - 1),
  rays: z.boolean(),
  size: z.union([z.literal(480), z.literal(1080)]),
});
export type CelPlan = z.infer<typeof plan>;
export const defaults: CelPlan = { video: null, range: null, references: [], sound: "original", look: 0, rays: false, size: 480 };
export function readPlan(value: unknown): CelPlan | null {
  const result = plan.safeParse(value);
  if (!result.success || (result.data.range && !result.data.video) || (result.data.result && !result.data.range)) return null;
  return result.data;
}
export function shortLink(video: string, preset: string, selection: NonNullable<CelPlan["range"]>) {
  const { startTime, endTime } = selection;
  if (!url.safeParse(video).success || !/^[\w-]{1,120}$/.test(preset) || endTime - startTime < SHORTS.minSeconds) {
    throw new Error("Select at least four seconds from a saved clip.");
  }
  return "/shorts?" + new URLSearchParams({ video, preset, start: startTime.toFixed(2), end: endTime.toFixed(2) });
}

type RGB = [number, number, number];
const luma = (r: number, g: number, b: number) => (77 * r + 150 * g + 29 * b) >> 8;

/** Blend palette swatches from each reference equally, independent of its pixel dimensions. */
export function palette(look: number, samples: Uint8ClampedArray[]): RGB[] {
  const base = looks[look].ink.map((hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB);
  const sum = base.map(() => [0, 0, 0, 0]);
  for (const data of samples) {
    const bins = base.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const row = bins[Math.floor(luma(data[i], data[i + 1], data[i + 2]) * 5 / 256)];
      row[0] += data[i]; row[1] += data[i + 1]; row[2] += data[i + 2]; row[3]++;
    }
    for (const [i, bin] of bins.entries()) {
      if (!bin[3]) continue;
      for (let c = 0; c < 3; c++) sum[i][c] += bin[c] / bin[3];
      sum[i][3]++;
    }
  }
  return base.map((row, i) => sum[i][3]
    ? row.map((x, c) => Math.round(x * 0.35 + 0.65 * sum[i][c] / sum[i][3])) as RGB : row);
}

/** Scan from the upper left so the pixels used to find each contour still contain source colors. */
export function inkPixels(data: Uint8ClampedArray, width: number, colors: RGB[], dots: boolean) {
  const stride = width * 4;
  if (!Number.isInteger(width) || width <= 0 || data.length % stride !== 0) throw new Error("Choose a complete frame.");
  for (let start = 0; start < data.length; start += stride) {
    for (let i = start; i < start + stride; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const y = luma(r, g, b);
      const right = i + 4 < start + stride ? luma(data[i + 4], data[i + 5], data[i + 6]) : y;
      const k = i + stride;
      const down = k < data.length ? luma(data[k], data[k + 1], data[k + 2]) : y;
      const edge = Math.abs(y - right) + Math.abs(y - down) > 31;
      const dot = dots && y < 182 && (start / stride) % 4 === 0 && ((i - start) / 4) % 4 === 0;
      const ink = colors[edge || dot ? 0 : Math.floor(y * 5 / 256)];
      const keep = edge || dots ? 0 : 0.31;
      data[i] = ink[0] + keep * (r - y);
      data[i + 1] = ink[1] + keep * (g - y);
      data[i + 2] = ink[2] + keep * (b - y);
    }
  }
}
