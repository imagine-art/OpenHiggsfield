/**
 * Takes steady background noise out of a recording on this device: hiss, fans, traffic and mains hum.
 * No model is involved. The recording is read as short overlapping spectra. In every narrow band, the level
 * that remains between words is the noise, and each band is turned down by how much of it is noise at that moment.
 * One set of gains is used for both stereo channels, so voices stay where they were.
 */

export type CleanStrength = 'light' | 'standard' | 'strong';
/** `most` is the largest cut in dB. `over` treats the noise as that much stronger than measured, which also removes its flutter. */
export const CLEAN_STRENGTHS: Record<CleanStrength, { most: number; over: number }> = {
  light: { most: 10, over: 1.3 },
  standard: { most: 18, over: 1.8 },
  strong: { most: 28, over: 2.6 },
};
/** `before` and `after` are the levels of the quietest moments in dB below full scale, or null when those are silent. */
export interface Cleaned { channels: Float32Array<ArrayBuffer>[]; before: number | null; after: number | null }

const OVERLAP = 4;
/** Each noise reading covers four seconds, long enough to hold a gap between words. */
const SECTION = 4;
/** The level that a band stays under for this share of a section. */
const QUIET = .15;
/** That level sits below the mean of the noise. Measured on white noise. */
const LIFT = 1.45;
/** Spectra averaged before looking for the quiet level. */
const SMOOTH = 8;
/** Share of the previous result in the estimate of the voice. Lower values leave warbling tones behind. */
const MEMORY = .97;
const SILENCE = 1e-10;

/** An in-place FFT of one power-of-two size. Swapping the arguments runs it backwards, without the 1/size. */
function transform(size: number) {
  const cos = Float64Array.from({ length: size / 2 }, (_, k) => Math.cos(2 * Math.PI * k / size));
  const sin = Float64Array.from({ length: size / 2 }, (_, k) => -Math.sin(2 * Math.PI * k / size));
  return (re: Float64Array, im: Float64Array) => {
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const a = re[i]!, b = im[i]!;
        re[i] = re[j]!; im[i] = im[j]!; re[j] = a; im[j] = b;
      }
    }
    for (let half = 1; half < size; half *= 2) {
      const step = size / half / 2;
      for (let from = 0; from < size; from += half * 2) for (let k = 0; k < half; k++) {
        const i = from + k, j = i + half, wr = cos[k * step]!, wi = sin[k * step]!;
        const tr = wr * re[j]! - wi * im[j]!, ti = wr * im[j]! + wi * re[j]!;
        re[j] = re[i]! - tr; im[j] = im[i]! - ti; re[i]! += tr; im[i]! += ti;
      }
    }
  };
}

/** Level of the quietest tenth of a recording, leaving out digital silence, over the same moments before and after. */
function quietest(before: Float32Array[], after: Float32Array[], rate: number) {
  const part = Math.round(rate / 20), rows: [number, number][] = [];
  const energy = (channels: Float32Array[], from: number) => {
    let sum = 0;
    for (const channel of channels) for (let i = from; i < from + part; i++) sum += channel[i]! ** 2;
    return sum / part / channels.length;
  };
  for (let at = 0; at + part <= before[0]!.length; at += part) {
    const level = energy(before, at);
    if (level > SILENCE) rows.push([level, energy(after, at)]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  const kept = rows.slice(0, Math.ceil(rows.length / 10));
  const level = (side: 0 | 1) => {
    const mean = kept.reduce((sum, row) => sum + row[side], 0) / kept.length;
    return kept.length && mean > 0 ? 10 * Math.log10(mean) : null;
  };
  return { before: level(0), after: level(1) };
}

/** Takes one or two channels of equal length. The result has the same length and timing. */
export async function cleanSound(input: Float32Array[], rate: number, strength: CleanStrength, signal?: AbortSignal,
  progress: (done: number) => void = () => {}): Promise<Cleaned> {
  const size = 2 ** Math.round(Math.log2(rate * .043)), hop = size / OVERLAP, bins = size / 2 + 1;
  const [left, right] = input as [Float32Array, Float32Array?];
  const frames = Math.ceil(left.length / hop) + OVERLAP - 1;
  const fft = transform(size);
  const window = Float64Array.from({ length: size }, (_, i) => Math.sin(Math.PI * (i + .5) / size));
  const re = new Float64Array(size), im = new Float64Array(size), power = new Float32Array(bins);
  let rested = performance.now();
  async function rest(done: number) {
    signal?.throwIfAborted();
    if (performance.now() - rested < 30) return;
    progress(done);
    await new Promise(resolve => setTimeout(resolve));
    signal?.throwIfAborted();
    rested = performance.now();
  }
  // Two real channels fit in one complex transform. The pair of mirrored bins then holds the power of both.
  function read(frame: number) {
    const from = (frame - OVERLAP + 1) * hop;
    for (let i = 0; i < size; i++) {
      re[i] = (left[from + i] ?? 0) * window[i]!;
      im[i] = right ? (right[from + i] ?? 0) * window[i]! : 0;
    }
    fft(re, im);
    for (let k = 0; k < bins; k++) {
      const m = (size - k) % size;
      power[k] = (re[k]! ** 2 + im[k]! ** 2 + re[m]! ** 2 + im[m]! ** 2) / 2;
    }
  }

  // Pass one: the noise in each band, read every half section so it can follow a slow change.
  const span = Math.min(frames, Math.round(SECTION * rate / hop)), stride = Math.max(1, span >> 1);
  const sections = Math.max(1, Math.ceil((frames - span) / stride) + 1);
  const history = Array.from({ length: bins }, () => new Float32Array(span));
  const sum = new Float64Array(bins), recent = Array.from({ length: SMOOTH }, () => new Float32Array(bins));
  const noise: Float32Array[] = [];
  for (let frame = 0; frame < frames; frame++) {
    read(frame);
    const old = recent[frame % SMOOTH]!;
    for (let k = 0; k < bins; k++) {
      sum[k] = Math.max(0, sum[k]! + power[k]! - old[k]!);
      old[k] = power[k]!;
      history[k]![frame % span] = sum[k]! / Math.min(SMOOTH, frame + 1);
    }
    if (noise.length < sections && (frame === frames - 1 || frame + 1 === span + noise.length * stride)) {
      noise.push(Float32Array.from(history, band => {
        // Digital silence before or after a recording says nothing about its noise.
        const heard = band.filter(value => value > SILENCE).sort();
        return (heard[Math.floor(heard.length * QUIET)] ?? 0) * LIFT;
      }));
    }
    await rest(.4 * frame / frames);
  }
  // A section filled by one long sound has no gap to read. Keep it near the usual level for the recording.
  for (let k = 0; k < bins; k++) {
    const usual = noise.map(row => row[k]!).sort((a, b) => a - b)[noise.length >> 1]!;
    for (const row of noise) row[k] = Math.min(row[k]!, usual * 4);
  }

  // Pass two: turn each band down and add the overlapping pieces back together.
  const { most, over } = CLEAN_STRENGTHS[strength], least = 10 ** (-most / 20);
  const channels = input.map(channel => new Float32Array(channel.length));
  const voice = new Float64Array(bins), gains = new Float64Array(bins), scale = 2 / OVERLAP / size;
  for (let frame = 0; frame < frames; frame++) {
    read(frame);
    const place = Math.min(noise.length - 1, Math.max(0, (frame - span / 2) / stride));
    const a = noise[Math.floor(place)]!, b = noise[Math.ceil(place)]!, mix = place % 1;
    for (let k = 0; k < bins; k++) {
      const floor = (a[k]! * (1 - mix) + b[k]! * mix) * over;
      if (floor <= 0) { gains[k] = 1; voice[k] = power[k]!; continue; }
      const above = Math.max(0, power[k]! / floor - 1);
      const ratio = MEMORY * voice[k]! / floor + (1 - MEMORY) * above;
      // The first sound after a gap is judged by itself, so words keep their attack.
      const gain = Math.max(ratio / (1 + ratio), above > 8 ? above / (1 + above) : 0);
      voice[k] = gain * gain * power[k]!;
      gains[k] = Math.max(least, gain);
    }
    for (let k = 0; k < size; k++) {
      const gain = gains[k < bins ? k : size - k]!;
      re[k]! *= gain; im[k]! *= gain;
    }
    fft(im, re);
    const from = (frame - OVERLAP + 1) * hop;
    for (let i = Math.max(0, -from); i < size && from + i < left.length; i++) {
      channels[0]![from + i]! += re[i]! * window[i]! * scale;
      if (right) channels[1]![from + i]! += im[i]! * window[i]! * scale;
    }
    await rest(.4 + .6 * frame / frames);
  }
  return { channels, ...quietest(input, channels, rate) };
}
