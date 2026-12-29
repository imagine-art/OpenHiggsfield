import { toStl, toThreeMf, watertightCheck, type TriMesh } from "@/lib/print3d";

/** One height sample at each vertex on the top of the plate. Dimensions below are in millimetres. */
export interface ReliefPhoto {
  columns: number;
  rows: number;
  aspect: number;
  pixels: Uint8ClampedArray;
}

export interface ReliefSettings {
  length: number;
  rise: number;
  invert: boolean;
}

export const RELIEF_DEFAULTS: ReliefSettings = { length: 100, rise: 6, invert: false };
export const PLATE_MM = 2;
const MAX_SAMPLES = 160;

export function reliefSettings(raw: string | null): ReliefSettings {
  try {
    const settings = JSON.parse(raw ?? "null");
    const valid = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
    if (valid(settings?.length, 40, 200) && valid(settings?.rise, 1, 20) && typeof settings.invert === "boolean")
      return { length: settings.length, rise: settings.rise, invert: settings.invert };
  } catch {}
  return RELIEF_DEFAULTS;
}

export function reliefSampleSize(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2 || width * height > 64_000_000)
    throw new Error("Choose a photo between 2 pixels per side and 64 megapixels.");
  const ratio = Math.min(1, MAX_SAMPLES / Math.max(width, height));
  return { columns: Math.max(2, Math.round(width * ratio)), rows: Math.max(2, Math.round(height * ratio)), aspect: width / height };
}

/** Raise the light areas (or dark areas when inverted). Transparent pixels stay at the backing plate. */
export function photoRelief(photo: ReliefPhoto, settings: ReliefSettings) {
  const { columns, rows, pixels, aspect } = photo;
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 2 || rows < 2 ||
      Math.max(columns, rows) > MAX_SAMPLES || !Number.isFinite(aspect) || aspect <= 0 || pixels.length !== columns * rows * 4)
    throw new Error("The photo dimensions are invalid. Choose another image.");
  const { length, rise, invert } = settings;
  const width = length * Math.min(1, aspect);
  const height = length / Math.max(1, aspect);
  const count = columns * rows;
  const positions = new Float32Array(count * 6);
  // Both faces and every edge of the four walls. Shared indices keep the mesh closed.
  const indices = new Uint32Array(12 * ((columns - 1) * (rows - 1) + columns + rows - 2));
  let at = 0, highest = PLATE_MM;
  const face = (a: number, b: number, c: number) => {
    indices[at++] = a;
    indices[at++] = b;
    indices[at++] = c;
  };
  const wall = (a: number, b: number) => {
    face(b, a, a + count);
    face(b, a + count, b + count);
  };
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const i = row * columns + col, p = i * 4;
      const light = (pixels[p] * 0.2126 + pixels[p + 1] * 0.7152 + pixels[p + 2] * 0.0722) / 255;
      const z = PLATE_MM + rise * (invert ? 1 - light : light) * pixels[p + 3] / 255;
      const x = width * col / (columns - 1);
      // Browser rows run down from the top. The print bed's Y axis points up the image.
      const y = height * (1 - row / (rows - 1));
      positions.set([x, y, z], i * 3);
      positions.set([x, y, 0], (i + count) * 3);
      highest = Math.max(highest, z);
      if (col < columns - 1 && row < rows - 1) {
        const b = i + 1, c = i + columns, d = c + 1;
        face(i, c, b);
        face(b, c, d);
        face(i + count, b + count, c + count);
        face(b + count, d + count, c + count);
      }
      if (col === 0 && row < rows - 1) wall(i, i + columns);
      if (col === columns - 1 && row > 0) wall(i, i - columns);
      if (row === 0 && col > 0) wall(i, i - 1);
      if (row === rows - 1 && col < columns - 1) wall(i, i + 1);
    }
  }
  return { positions, indices, width, height, highest };
}

/** Coordinates already place the flat back on the bed. No rescaling of a user's dimensions. */
export function printRelief(mesh: TriMesh, format: "stl" | "3mf") {
  if (!watertightCheck(mesh).watertight) throw new Error("The surface has an open edge. Pick a different photo and try again.");
  return format === "stl" ? toStl(mesh.positions, mesh.indices) : toThreeMf(mesh.positions, mesh.indices, "Photo relief");
}
