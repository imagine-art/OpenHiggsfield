/** A soft black/white mask in the source image's pixel coordinates. */
export const REGION_LOOKS = ["Monochrome", "Warmer", "Cooler", "Lift shadows", "Deepen"] as const;
export type RegionLook = (typeof REGION_LOOKS)[number];

export function gradeSelection(
  source: Uint8ClampedArray,
  mask: Uint8ClampedArray,
  look: RegionLook,
  amount: number,
  outside: boolean,
  allowEmptyStrip = false,
): Uint8ClampedArray | null {
  if (!source.length || source.length !== mask.length || source.length % 4) throw new Error("Repaint the area on this picture.");
  if (!Number.isFinite(amount) || amount < 1 || amount > 100) throw new Error("Choose a strength from 1 to 100.");
  const result = new Uint8ClampedArray(source);
  let selected = false;
  for (let i = 0; i < source.length; i += 4) {
    // The mask is opaque with coverage in the colour channel, including at soft edges.
    const coverage = (mask[i] * mask[i + 3]) / 65025;
    const mix = (outside ? 1 - coverage : coverage) * amount / 100;
    if (!mix || !source[i + 3]) continue;
    selected = true;
    const r = source[i], g = source[i + 1], b = source[i + 2];
    const luma = .2126 * r + .7152 * g + .0722 * b;
    let red = r, green = g, blue = b;
    switch (look) {
      case "Monochrome": red = green = blue = luma; break;
      case "Warmer": red += (255 - r) * .25; blue *= .72; break;
      case "Cooler": red *= .76; blue += (255 - b) * .28; break;
      case "Lift shadows": {
        const lift = 55 * (1 - luma / 255) ** 2;
        red += lift;
        green += lift;
        blue += lift;
        break;
      }
      case "Deepen": red *= .58; green *= .58; blue *= .58; break;
    }
    result[i] = r + (red - r) * mix;
    result[i + 1] = g + (green - g) * mix;
    result[i + 2] = b + (blue - b) * mix;
  }
  if (!selected && allowEmptyStrip) return null;
  if (!selected) throw new Error("No visible pixels selected. Switch the area or paint again.");
  return result;
}
