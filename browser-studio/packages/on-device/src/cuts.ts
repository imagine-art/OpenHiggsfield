// Adapted from PySceneDetect's ContentDetector (50123cbf), Brandon Castellano.
// BSD-3-Clause, see licenses/pyscenedetect.txt and the shipped notices.
import { mediaEvent, readCadence } from './convert.ts';

export interface CutScore { time: number; score: number }
export interface CutAnalysis {
  duration: number; width: number; height: number; frames: CutScore[];
  sound?: AudioBuffer; audioProblem?: string;
}

/** Match OpenCV's 8-bit HSV ranges (hue 0–179). Edge scoring is off by default. */
export function components(rgba: Uint8ClampedArray) {
  const hsv = new Uint8Array((rgba.length / 4) * 3);
  for (let i = 0, p = 0; i < rgba.length; i += 4) {
    const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!;
    const value = Math.max(r, g, b), delta = value - Math.min(r, g, b);
    const sector = !delta ? 0 : value === r ? (g - b) / delta : value === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    hsv[p++] = Math.round((sector + 6) * 30) % 180;
    hsv[p++] = value ? Math.round(delta * 255 / value) : 0;
    hsv[p++] = value;
  }
  return hsv;
}
export function frameScore(a: Uint8Array, b: Uint8Array) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!);
  return sum / a.length;
}

/** Keep the strongest candidate when two events would leave a very short clip. */
export function selectCuts(frames: CutScore[], duration: number, threshold = 27, gap = .25, limit = 11) {
  const times: number[] = [];
  for (const { time } of frames.filter(f => f.score >= threshold).sort((a,b) => b.score - a.score)) {
    if (time >= gap && time <= duration - gap && times.every(t => Math.abs(t - time) >= gap)) times.push(time);
    if (times.length >= limit) break;
  }
  return times.sort((a,b) => a - b);
}

/** Read source timestamps once. Only two 128px-wide arrays are needed for detection. */
export async function scanCuts(file: Blob, signal: AbortSignal, progress: (part: number) => void,
  selection?: { from: number; length: number }): Promise<CutAnalysis> {
  signal.throwIfAborted();
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  try {
    video.preload = 'auto'; video.muted = true; video.playsInline = true;
    const ready = mediaEvent(video, 'loadeddata', signal);
    video.src = url;
    await ready;
    // The editor already has the source sound. Seek in the video element so a
    // ten-minute file never needs to be copied or decoded just to find cuts.
    const bytes = selection || file.size > 100 * 1024 * 1024 ? undefined : await file.arrayBuffer();
    const cadence = bytes && readCadence(bytes);
    const duration = selection?.length ?? cadence?.duration ?? video.duration;
    const { videoWidth: width, videoHeight: height } = video;
    if (!width || !height || !Number.isFinite(duration) || duration < .25)
      throw Error('Choose a clip at least a quarter of a second long.');
    const result: CutAnalysis = { duration: Math.round(duration * 1000) / 1000, width, height, frames: [] };
    const scale = Math.min(1, 128 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('This browser cannot read the clip. Try a different browser.');
    const count = cadence?.times.length ?? Math.ceil(duration * 24);
    const step = Math.max(1, Math.ceil(count / (selection ? 4800 : 2400)));
    let previous: Uint8Array | undefined;
    for (let i = 0; i < count; i += step) {
      signal.throwIfAborted();
      const time = cadence?.times[i] ?? i / 24;
      const end = cadence?.times[i + 1] ?? (cadence ? duration : (i + 1) / 24);
      if ((i > 0 || selection?.from) && end > time) {
        const frame = mediaEvent(video, 'seeked', signal);
        video.currentTime = (selection?.from ?? 0) + Math.min((time + end) / 2, duration - .001);
        await frame;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const data = components(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
      if (previous) result.frames.push({ time: Math.round(time * 1000) / 1000, score: frameScore(previous, data) });
      previous = data;
      progress(.92 * (i + 1) / count);
    }
    if (bytes && cadence?.audio !== false) {
      try {
        const ctx = new OfflineAudioContext(2, 1, 48000);
        const track = await ctx.decodeAudioData(bytes);
        if (track.numberOfChannels <= 2) result.sound = track;
        else result.audioProblem = 'The reference has more than two audio channels. Use a stereo copy to keep sound.';
      } catch { result.audioProblem = 'No playable audio was found. Choose a clip with supported audio or continue silently.'; }
    }
    signal.throwIfAborted(); progress(1);
    return result;
  } finally {
    video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url);
  }
}
