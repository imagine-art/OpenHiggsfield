import { z } from "zod";
import { HOOK_SECONDS, type HookSignal } from "@/lib/av/virality";

const signal = z.object({
  id: z.enum(["motion", "change", "faces", "text", "sound", "contrast", "format"]),
  label: z.string().max(80),
  verdict: z.enum(["strong", "ok", "weak", "unknown"]),
  detail: z.string().max(512),
  tip: z.string().max(512).optional(),
  at: z.number().min(0).max(HOOK_SECONDS).optional(),
});
const report = z.object({
  seconds: z.number().positive().max(HOOK_SECONDS),
  signals: z.array(signal).length(7).refine((rows) => new Set(rows.map((row) => row.id)).size === 7),
});

export type HookReport = { seconds: number; signals: HookSignal[] };

/** Save only the seven visible findings. No clip, name, thumbnail, waveform or detector input. */
export function readReport(v: unknown): HookReport | null {
  const result = report.safeParse(v);
  return result.success ? result.data : null;
}
