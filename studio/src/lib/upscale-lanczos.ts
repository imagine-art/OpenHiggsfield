/** A browser-only still resize. No generation, inference, or access to the network. */
export type Scale = 2 | 4;

export function outputSize(w: number, h: number, scale: Scale) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error("Choose a readable still image.");
  }
  if (scale !== 2 && scale !== 4) throw new Error("Choose 2× or 4×.");
  const width = w * scale, height = h * scale;
  if (width > 8192 || height > 8192 || width * height > 4096 ** 2) {
    throw new Error("Use a smaller image" + (scale === 4 ? " or try 2×" : "") + ". The result can be up to 16.8 megapixels and 8192 pixels on either side.");
  }
  return { width, height };
}

const taps = 6;
const sinc = (x: number) => x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);

/** Map pixel centers, normalize the Lanczos-3 window, extend the edges as constant colors. */
function coefficients(n: number, scale: Scale) {
  const indices = new Uint16Array(n * scale * taps);
  const weights = new Float64Array(indices.length);
  for (let i = 0; i < n * scale; i++) {
    const center = (i + 0.5) / scale - 0.5;
    const start = Math.floor(center) - 2;
    let sum = 0;
    for (let k = 0; k < taps; k++) {
      const index = start + k;
      const x = center - index;
      const w = sinc(x) * sinc(x / 3);
      indices[i * taps + k] = Math.max(0, Math.min(n - 1, index));
      weights[i * taps + k] = w;
      sum += w;
    }
    for (let k = 0; k < taps; k++) weights[i * taps + k] /= sum;
  }
  return { indices, weights };
}

function transfer(count: number, convert: (x: number) => number) {
  return Float32Array.from({ length: count + 1 }, (_, i) => convert(i / count));
}
/** Premultiply in linear light before filtering. Only the six rows touched by the vertical pass
 * are kept in memory. This also avoids clipping out-of-gamut values between the two passes. */
export function enlargeRgba(src: Uint8ClampedArray, w: number, h: number, scale: Scale, progress?: (percent: number) => void) {
  const { width, height } = outputSize(w, h, scale);
  if (src.length !== w * h * 4) throw new Error("This image is incomplete. Choose it again.");
  const linear = transfer(255, (x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  const encoded = transfer(65535, (x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  const toByte = (x: number) => encoded[Math.round(Math.max(0, Math.min(1, x)) * 65535)];
  const dst = new Uint8ClampedArray(width * height * 4);
  const horizontal = coefficients(w, scale), vertical = coefficients(h, scale);
  const cache = Array.from({ length: taps }, () => ({ y: -1, line: new Float32Array(width * 4) }));
  const lines = new Array<Float32Array>(taps);
  function row(y: number) {
    const slot = cache[y % taps];
    if (slot.y === y) return slot.line;
    slot.y = y;
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < taps; k++) {
        const at = x * taps + k;
        const i = 4 * (y * w + horizontal.indices[at]);
        const weight = horizontal.weights[at] * src[i + 3];
        r += linear[src[i]] * weight;
        g += linear[src[i + 1]] * weight;
        b += linear[src[i + 2]] * weight;
        a += weight;
      }
      slot.line[4 * x] = r;
      slot.line[4 * x + 1] = g;
      slot.line[4 * x + 2] = b;
      slot.line[4 * x + 3] = a;
    }
    return slot.line;
  }

  let last = 0;
  for (let y = 0; y < height; y++) {
    for (let k = 0; k < taps; k++) lines[k] = row(vertical.indices[y * taps + k]);
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      const i = x * 4;
      for (let k = 0; k < taps; k++) {
        const weight = vertical.weights[y * taps + k];
        const line = lines[k];
        r += line[i] * weight;
        g += line[i + 1] * weight;
        b += line[i + 2] * weight;
        a += line[i + 3] * weight;
      }
      if (a <= 0.5) continue;
      const offset = 4 * (y * width + x);
      dst[offset] = toByte(r / a);
      dst[offset + 1] = toByte(g / a);
      dst[offset + 2] = toByte(b / a);
      dst[offset + 3] = a;
    }
    const done = Math.floor(100 * (y + 1) / height);
    if (done !== last) progress?.(done);
    last = done;
  }
  return { data: dst, width, height };
}
