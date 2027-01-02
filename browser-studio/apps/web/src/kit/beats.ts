/** Find a steady beat in a soundtrack and move storyboard cuts onto it. Everything runs on this device. */

/** Envelope frames per second. 10 ms is finer than one frame of a 60 fps film. */
export const RATE = 100;
/** Longer tracks are analysed for their first two minutes; the grid continues after that. */
export const LISTEN = 120;
export const MIN_BPM = 50;
export const MAX_BPM = 220;

export interface Beat {
  /** Beats per minute. */
  bpm: number;
  /** Seconds from the start of the recording to its first beat, below one beat period. */
  first: number;
  /** How far the beat stands out from the rest of the music. Above 3 it is usually clear; noise and held chords stay near 2. */
  strength: number;
  steady: boolean;
}

/** Average all channels into one, keeping at most `seconds` of audio. */
export function mono(channels: readonly Float32Array[], sampleRate: number, seconds = LISTEN) {
  if (!channels.length) throw Error('This recording has no sound channels.');
  const length = Math.min(channels[0]!.length, Math.round(seconds * sampleRate));
  const out = new Float32Array(length);
  for (const channel of channels) for (let i = 0; i < length; i++) out[i]! += (channel[i] ?? 0) / channels.length;
  return out;
}

/** In-place radix-2 FFT of a power-of-two length. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = -2 * Math.PI / size, half = size >> 1;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(step * k), wi = Math.sin(step * k);
      for (let i = k; i < n; i += size) {
        const j = i + half, tr = wr * re[j]! - wi * im[j]!, ti = wr * im[j]! + wi * re[j]!;
        re[j] = re[i]! - tr; im[j] = im[i]! - ti; re[i]! += tr; im[i]! += ti;
      }
    }
  }
}

const SIZE = 512, BANDS = 32, LOW = 40, HIGH = 5000;
/** Rises smaller than this, in log loudness averaged over the bands, are flutter in a held sound rather than a new note. */
const FLOOR = .1;

/**
 * How suddenly each part of the spectrum gets louder, RATE times a second.
 * Kicks, snares and plucked notes give sharp peaks; held chords stay near zero.
 */
export function onsets(samples: Float32Array, sampleRate: number) {
  if (!(sampleRate > 0)) throw Error('This recording has no sample rate.');
  // About 11 kHz is enough for drums and keeps the work small.
  const factor = Math.max(1, Math.round(sampleRate / 11025)), rate = sampleRate / factor;
  const audio = new Float32Array(Math.floor(samples.length / factor));
  for (let i = 0; i < audio.length; i++) {
    let sum = 0;
    for (let j = 0; j < factor; j++) sum += samples[i * factor + j]!;
    audio[i] = sum / factor;
  }
  const hop = rate / RATE, frames = Math.floor(audio.length / hop);
  const window = Float64Array.from({ length: SIZE }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / SIZE));
  const edges = Array.from({ length: BANDS + 1 }, (_, b) =>
    Math.min(SIZE / 2, Math.max(1, Math.round(LOW * (HIGH / LOW) ** (b / BANDS) * SIZE / rate))));
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
  let last = new Float64Array(BANDS), now = new Float64Array(BANDS);
  const flux = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    // Windows are centred on the frame time so peaks are not reported early.
    const from = Math.round(f * hop) - SIZE / 2;
    for (let i = 0; i < SIZE; i++) { re[i] = (audio[from + i] ?? 0) * window[i]!; im[i] = 0; }
    fft(re, im);
    let rise = 0;
    for (let b = 0; b < BANDS; b++) {
      let power = 0;
      const top = Math.max(edges[b]! + 1, edges[b + 1]!);
      for (let k = edges[b]!; k < top; k++) power += re[k]! * re[k]! + im[k]! * im[k]!;
      now[b] = Math.log1p(100 * power / (top - edges[b]!));
      rise += Math.max(0, now[b]! - last[b]!);
    }
    // Skip frames whose window still reaches before the recording starts.
    flux[f] = from >= 0 && f ? rise / BANDS : 0;
    [last, now] = [now, last];
  }
  // Remove the slow swell of the music so a crescendo is not mistaken for beats.
  const half = Math.round(RATE * .15), out = new Float32Array(frames);
  let sum = 0, count = 0, peak = 0;
  for (let f = -half; f < frames; f++) {
    const add = f + half, drop = f - half - 1;
    if (add < frames) { sum += flux[add]!; count++; }
    if (drop >= 0) { sum -= flux[drop]!; count--; }
    if (f < 0) continue;
    const value = Math.max(0, flux[f]! - sum / count - FLOOR);
    out[f] = value; peak = Math.max(peak, value);
  }
  if (peak > 0) for (let f = 0; f < frames; f++) out[f]! /= peak;
  return out;
}

const at = (env: Float32Array, t: number) => {
  const i = Math.floor(t);
  if (i < 0 || i + 1 >= env.length) return 0;
  return env[i]! + (env[i + 1]! - env[i]!) * (t - i);
};
/** Mean envelope on a grid of beats, sampling either side so a tiny drift still counts. */
function comb(env: Float32Array, period: number, phase: number) {
  let sum = 0, n = 0;
  for (let t = phase; t + 1 < env.length; t += period, n++) sum += Math.max(at(env, t), .7 * at(env, t - .5), .7 * at(env, t + .5));
  return n ? sum / n : 0;
}

/** Estimate tempo and the first beat from an onset envelope made by `onsets`. */
export function findBeat(env: Float32Array): Beat {
  if (env.length < RATE * 4) throw Error('Use a soundtrack of at least four seconds to find its beat.');
  if (!env.some(v => v > 0)) throw Error('No beat was found. The soundtrack is silent or has no clear rhythm.');
  const minLag = Math.floor(RATE * 60 / MAX_BPM), maxLag = Math.ceil(RATE * 60 / MIN_BPM);
  const acf = new Float64Array(maxLag * 2 + 2);
  for (let lag = minLag; lag < acf.length && lag < env.length; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < env.length; i++) sum += env[i]! * env[i + lag]!;
    acf[lag] = sum / (env.length - lag);
  }
  // Prefer tempos people usually count in, but let a strong period win.
  let lag = 0, best = -1;
  for (let l = minLag; l <= maxLag; l++) {
    const bpm = RATE * 60 / l;
    const prior = Math.exp(-.5 * (Math.log2(bpm / 120) / .9) ** 2);
    const score = (acf[l]! + .5 * (acf[2 * l] ?? 0)) * prior;
    if (score > best) { best = score; lag = l; }
  }
  if (best <= 0) throw Error('No beat was found. The soundtrack is silent or has no clear rhythm.');
  // Search finely around the rough tempo for the grid that lands on the most peaks.
  const rough = RATE * 60 / lag;
  let bpm = rough, phase = 0, top = -1;
  for (let b = rough * .97; b <= rough * 1.03; b += .02) {
    const period = RATE * 60 / b;
    for (let p = 0; p < period; p += 1) {
      const score = comb(env, period, p);
      if (score > top) { top = score; bpm = b; phase = p; }
    }
  }
  const period = RATE * 60 / bpm;
  for (let p = Math.max(0, phase - 1); p <= phase + 1; p += .1) {
    const score = comb(env, period, p);
    if (score > top) { top = score; phase = p; }
  }
  let others = 0, n = 0;
  for (let p = 0; p < period; p += 1, n++) others += comb(env, period, p);
  const strength = others > 0 ? top / (others / n) : 0;
  bpm = Math.round(bpm * 10) / 10;
  // The window hears an attack about one frame before its peak.
  const first = ((phase + 1) % period) / RATE;
  return { bpm, first: Math.round(first * 1000) / 1000, strength: Math.round(strength * 100) / 100, steady: strength >= 3 };
}

export interface BeatPlan {
  /** New length of each shot in seconds, to the hundredth. */
  seconds: number[];
  /** Film time of each cut, the last one being the end of the film. */
  cuts: number[];
  /** Beat of the music each cut lands on, counted from 1. Zero or less is before the music starts. */
  beats: number[];
  /** Seconds between possible cuts. */
  spacing: number;
}

/**
 * Move every cut to the nearest beat in a group of `every` beats, keeping each
 * shot between `min` and `max` seconds. `delay` is where the soundtrack starts
 * in the film. The beat grid also continues before the music so early cuts stay musical.
 */
export function beatCuts(durations: readonly number[], beat: Pick<Beat, 'bpm' | 'first'>, every: number, delay = 0, min = 1, max = 12): BeatPlan {
  if (!durations.length) throw Error('Add a frame before cutting to the beat.');
  if (!(beat.bpm >= 20 && beat.bpm <= 400) || !Number.isFinite(beat.first) || beat.first < 0) throw Error('Enter a tempo between 20 and 400 beats per minute.');
  if (!Number.isInteger(every) || every < 1) throw Error('Cut every whole number of beats.');
  if (!Number.isFinite(delay) || delay < 0) throw Error('Check the soundtrack delay.');
  const period = 60 / beat.bpm, spacing = period * every;
  if (spacing > max - min) throw Error(`Cutting every ${every} beats leaves ${spacing.toFixed(2)} s between cuts. Choose fewer beats so every shot can stay between ${min} and ${max} seconds.`);
  const anchor = delay + beat.first;
  const cents = (t: number) => Math.round(t * 100);
  const seconds: number[] = [], cuts: number[] = [], beats: number[] = [];
  let previous = 0, target = 0;
  for (const length of durations) {
    target += length;
    const low = Math.ceil((previous + min - anchor) / spacing - 1e-9);
    const high = Math.floor((previous + max - anchor) / spacing + 1e-9);
    const k = Math.min(high, Math.max(low, Math.round((target - anchor) / spacing)));
    const cut = cents(anchor + k * spacing);
    seconds.push((cut - cents(previous)) / 100);
    cuts.push(cut / 100);
    beats.push(k * every + 1);
    previous = cut / 100;
  }
  return { seconds, cuts, beats, spacing };
}

/** Decode a soundtrack at a low rate and find its beat without sending it anywhere. `from` skips a part that is not used. */
export async function readBeat(blob: Blob, from = 0): Promise<Beat> {
  let audio: AudioBuffer;
  try { audio = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await blob.arrayBuffer()); }
  catch { throw Error('This browser could not decode the soundtrack. Try a WAV or MP3 file.'); }
  await new Promise(resolve => setTimeout(resolve));
  const skip = Math.round(from * audio.sampleRate);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i).subarray(skip));
  return findBeat(onsets(mono(channels, audio.sampleRate, LISTEN), audio.sampleRate));
}
