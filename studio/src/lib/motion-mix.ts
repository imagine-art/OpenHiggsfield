import type { Preset } from "@/lib/catalog/types";

export interface MotionSettings {
  presetStrength?: number;
  mix?: { presetId: string; strength: number };
}

const motionId = (id: string | null) => !!id && /^(?:motion|effect)-[a-z0-9-]+$/.test(id);
const percent = (value: number) => String(Math.max(10, Math.min(100, Math.round(value * 20) * 5)));
const strength = (value: string | null) => value && /^(?:[1-9][05]|100)$/.test(value) ? Number(value) / 100 : undefined;

/** The Mix picker cannot add a second end frame or combine a preset with itself. */
export function fitsMix(primary: string, other: Preset | undefined): boolean {
  return !!other && (other.type === "effect" || other.type === "motion") && other.id !== primary && !other.inputs.some(input => input.key === "endImage");
}

/** Keep unknown ids pending until the studio has loaded its full preset catalogue. */
export function readMotionSettings(search: URLSearchParams): MotionSettings {
  const id = search.get("preset");
  if (!motionId(id)) return {};
  const other = search.get("mix");
  const presetStrength = strength(search.get("presetStrength"));
  return {
    ...(presetStrength !== undefined && { presetStrength }),
    ...(other && motionId(other) && other !== id && { mix: { presetId: other, strength: strength(search.get("mixStrength")) ?? 0.6 } }),
  };
}

/** Change only the preset settings. Preserve a hand-off's files, text, model and anchors. */
export function withPreset(href: string, id: string | undefined, settings?: MotionSettings): string {
  const u = new URL(href, "http://x");
  if (id) u.searchParams.set("preset", id);
  else u.searchParams.delete("preset");
  for (const key of ["presetStrength", "mix", "mixStrength"]) u.searchParams.delete(key);
  if (id && motionId(id) && settings) {
    if (settings.presetStrength != null && Number.isFinite(settings.presetStrength)) u.searchParams.set("presetStrength", percent(settings.presetStrength));
    const mix = settings.mix;
    if (mix && motionId(mix.presetId) && mix.presetId !== id && Number.isFinite(mix.strength)) {
      u.searchParams.set("mix", mix.presetId);
      u.searchParams.set("mixStrength", percent(mix.strength));
    }
  }
  const rest = u.pathname + u.search + u.hash;
  return /^https?:\/\//.test(href) ? u.origin + rest : rest;
}
