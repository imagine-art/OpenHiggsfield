export const outlineLimit = 12000;
export const palettes = ["Ocean", "Clay", "Ink"] as const;
export type Palette = (typeof palettes)[number];
export type Outline = { text: string; palette: Palette };

export function parseOutline(value: unknown): Outline | null {
  const raw = value as Partial<Outline> | null;
  if (!raw || typeof raw.text !== "string" || raw.text.length > outlineLimit) return null;
  return { text: raw.text, palette: palettes.find(color => color === raw.palette) ?? "Ocean" };
}

export function slidesFrom(text: string) {
  return text.replaceAll("\r\n", "\n").trim().split(/\n\s*\n/).map(block => {
    const [title,...body] = block.trim().split("\n");
    return { title: title.replace(/^#{1,6}\s+/, ""), notes: body.join("\n") };
  }).filter(slide => slide.title || slide.notes);
}

export function slideSource(text: string) {
  return slidesFrom(text).map(s => "# " + s.title + (s.notes ? "\n" + s.notes : "")).join("\n\n") + "\n";
}
