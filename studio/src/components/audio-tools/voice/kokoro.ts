// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import type { ModelSession } from "./model-runtime";

// English entries from tokenizer.json at the same revision as the model in files.ts.
const vocab: Record<string, number> = {
  ";": 1,
  ":": 2,
  ",": 3,
  ".": 4,
  "!": 5,
  "?": 6,
  "…": 10,
  " ": 16,
  A: 24,
  I: 25,
  O: 31,
  W: 39,
  Y: 41,
  b: 44,
  d: 46,
  f: 48,
  h: 50,
  i: 51,
  j: 52,
  k: 53,
  l: 54,
  m: 55,
  n: 56,
  p: 58,
  s: 61,
  t: 62,
  u: 63,
  v: 64,
  w: 65,
  z: 68,
  ɑ: 69,
  æ: 72,
  ɔ: 76,
  ð: 81,
  ʤ: 82,
  ə: 83,
  ɛ: 86,
  ɜ: 87,
  ɡ: 92,
  ɪ: 102,
  ŋ: 112,
  θ: 119,
  ɹ: 123,
  ʃ: 131,
  ʧ: 133,
  ʊ: 135,
  ʌ: 138,
  ʒ: 147,
  ˈ: 156,
  ˌ: 157,
};
export function tokens(line: string) {
  if (!line.length || line.length > 510) throw new Error("The line does not fit this voice.");
  const ids = new BigInt64Array(line.length + 2); // zero at both ends
  for (let i = 0; i < line.length; i++) {
    const id = vocab[line[i]!];
    if (!id) throw new Error("This voice could not read a sound.");
    ids[i + 1] = BigInt(id);
  }
  return ids;
}

const rate = 24000;
export function wave(parts: Int16Array<ArrayBuffer>[]) {
  const pause = new Int16Array(rate * 0.16);
  const pcm = parts.flatMap((part, i) => (i ? [pause, part] : [part]));
  const bytes = pcm.reduce((n, p) => n + p.byteLength, 0);
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const tag = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, bytes + 36, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, bytes, true);
  return new Blob([header, ...pcm], { type: "audio/wav" });
}

export async function speakLine({ ort, session }: ModelSession, line: string, voice: Float32Array, speed: number) {
  const ids = tokens(line);
  // Kokoro's 510 style rows correspond to lengths 1..510, before padding.
  const style = voice.subarray((line.length - 1) * 256, line.length * 256);
  const inputs = {
    input_ids: new ort.Tensor("int64", ids, [1, ids.length]),
    style: new ort.Tensor("float32", style, [1, 256]),
    speed: new ort.Tensor("float32", Float32Array.of(speed), [1]),
  };
  const output = await session.run(inputs);
  try {
    const samples = output[session.outputNames[0]!]!.data;
    if (!samples.every(Number.isFinite) || !samples.some((v) => Math.abs(v) > 0.001)) throw new Error("The voice made no usable sound.");
    return Int16Array.from(samples, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
  } finally {
    for (const t of Object.values(output)) t.dispose();
    for (const t of Object.values(inputs)) t.dispose();
  }
}
