export const options = {
  face: ["Amber", "Umber", "Blush", "Copper"],
  hair: ["Waves", "Bun", "Short curls", "Swept"],
  dress: ["Sea green", "Brick", "Violet", "Gold"],
  background: ["Lagoon", "Sunset", "Dusk", "Sand"],
} as const;

export const fields = Object.keys(options) as (keyof typeof options)[];
export type Drawing = Record<keyof typeof options, number> & { glasses: boolean };
export const examples: Drawing[] = [
  { face: 0, hair: 0, dress: 0, background: 1, glasses: false },
  { face: 1, hair: 2, dress: 3, background: 0, glasses: true },
  { face: 2, hair: 1, dress: 1, background: 3, glasses: false },
  { face: 3, hair: 3, dress: 2, background: 2, glasses: true },
  { face: 1, hair: 1, dress: 0, background: 2, glasses: false },
  { face: 0, hair: 2, dress: 1, background: 0, glasses: true },
];

export function restoreDrawing(input: unknown): Drawing | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const v = input as Drawing;
  if (typeof v.glasses !== "boolean") return null;
  if (fields.some((k) => !Number.isInteger(v[k]) || v[k] < 0 || v[k] >= options[k].length)) return null;
  return { face: v.face, hair: v.hair, dress: v.dress, background: v.background, glasses: v.glasses };
}

export function characterBrief(d: Drawing) {
  return "Illustrated portrait of a fictional adult with " + options.face[d.face].toLowerCase() +
    " skin and " + ["long dark waves", "dark hair in a high bun", "short dark curls", "swept back hair"][d.hair] +
    (d.glasses ? ", round glasses" : "") + " and a " + options.dress[d.dress].toLowerCase() +
    " jacket. Geometric " + options.background[d.background].toLowerCase() + " backdrop, warm light from the left, centered composition.";
}

export function sheetWithBrief(previous: unknown, brief: string) {
  const draft = previous && typeof previous === "object" && !Array.isArray(previous) ? previous as Record<string, unknown> : {};
  return { ...draft, mode: "describe", brief };
}
