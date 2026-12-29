// Sampling and palette decoding adapted from AnticPan/mini-pixel-art (MIT).
// See licenses/mini-pixel-art-MIT.txt and licenses/mini-pixel-art-NOTICE.txt.
const root = "https://huggingface.co/AnticPan/mini-pixel-art/resolve/bd954d7888f863e37a6af8846bb523bf6aec214f/";
export const spriteModel = {
  name: "Mini Pixel Art",
  files: { wasm: { url: root + "l-p1/model.onnx", size: 35359894, sha256: "27e1bd35f260863f0f7130bebf989f017109ad2d2d279a4fb909351644deec46" } },
};
export const paletteFile = { url: root + "palette.bin", size: 12291, sha256: "c847f2c7a43df1354a77813c5dc68a2cefbcac211b0ac4159d7d91480a990650" };
export const vocabFile = { url: root + "vocab.json", size: 192974, sha256: "a4568a00cc140e9b321f26a31bbed91dd15e9a664fa3f65b90e269d228456178" };

export const words = (caption: string) => caption.toLowerCase().match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g) ?? [];
export function encode(caption: string, vocab: Record<string, number>) {
  const tokens = words(caption);
  if (!tokens.length || tokens.length > 12) throw new Error("Use 1 to 12 English words to describe your sprite.");
  const ids = new BigInt64Array(24);
  let known = false;
  for (const [i, token] of tokens.entries()) {
    const id = Object.hasOwn(vocab, token) ? vocab[token] : 1;
    if (id > 2) known = true;
    ids[i] = BigInt(id);
  }
  if (!known) throw new Error("Try a simpler description with common words, such as a green cactus.");
  ids[12] = 2n; // unconditional batch
  return ids;
}

function noise(seed: number) {
  // Reproducible pairs of Gaussian samples from uniform draws.
  function draw() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  }
  const z = new Float32Array(2048);
  for (let i = 0; i < 1024; i += 2) {
    const r = Math.sqrt(-2 * Math.log(draw()));
    const theta = draw() * 2 * Math.PI;
    z[i] = r * Math.cos(theta);
    z[i + 1] = r * Math.sin(theta);
  }
  return z;
}

export const steps = 16;
export async function sample(seed: number, predict: (z: Float32Array, time: number, step: number) => Promise<Float32Array>) {
  const z = noise(seed);
  const time = (i: number) => i === steps ? 0 : 1 - 0.95 * i / (steps - 1);
  for (let step = 0; step < steps; step++) {
    z.copyWithin(1024, 0, 1024);
    const out = await predict(z, time(step), step);
    const ratio = time(step + 1) / time(step);
    if (out.length !== z.length) throw new Error("The model returned an unexpected image size.");
    for (let i = 0; i < 1024; i++) {
      const empty = out[i + 1024];
      const clean = empty + (i < 768 ? 1.5 : 1) * (out[i] - empty);
      z[i] = ratio * z[i] + (1 - ratio) * clean;
    }
  }
  return z.slice(0, 1024);
}

export function pixels(z: Float32Array, palette: Uint8Array) {
  if (palette.byteLength !== paletteFile.size || z.length !== 1024 || !z.every(Number.isFinite)) {
    throw new Error("The image is incomplete. Try a new seed.");
  }
  const rgba = new Uint8ClampedArray(1024);
  let visible = 0;
  for (let p = 0; p < 256; p++) {
    if (z[768 + p] < 0) continue;
    const r = (z[p] + 1) * 127.5, g = (z[p + 256] + 1) * 127.5, b = (z[p + 512] + 1) * 127.5;
    let best = Infinity, index = 3;
    for (let j = 3; j < palette.length; j += 3) {
      const d = (r - palette[j]) ** 2 + (g - palette[j + 1]) ** 2 + (b - palette[j + 2]) ** 2;
      if (d < best) { index = j; best = d; }
    }
    rgba.set(palette.subarray(index, index + 3), p * 4);
    rgba[p * 4 + 3] = 255;
    visible++;
  }
  if (!visible) throw new Error("The model drew an empty sprite. Try a new seed or simpler words.");
  return rgba;
}
