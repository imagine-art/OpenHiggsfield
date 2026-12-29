// Connect the tiled Real-ESRGAN pass from massless to the studio's MP4 reader
// and writer. Like xinntao/Real-ESRGAN's video runner, process one frame at
// a time and preserve the source's sound and frame timestamps.
import { mediaEvent } from './convert.ts';
import { movieSource, type AudioCopy } from './movie-source.ts';
import { writeMovie } from './movie.ts';
import { enlargeFrame, enlargeLimit } from './pictures.ts';
import type { Progress } from './stage.ts';

export interface PixelSize { width: number; height: number }
export interface ClipInfo extends PixelSize { seconds: number; frames: number; fps: number; audio: boolean }

export function checkClip({ seconds, frames, fps, width, height }: ClipInfo) {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 60.001) throw Error('Trim your clip to 60 seconds or less.');
  if (frames < 2 || !Number.isFinite(fps) || fps < 1 || fps > 60.05) throw Error('Choose a clip with two or more frames at 1–60 frames per second.');
  if (width < 1 || height < 1 || width * height > 3840 * 2160) throw Error('Choose a clip up to 4K.');
}
export function enlargedSize(size: PixelSize, factor: 2 | 4, video = false) {
  const reason = enlargeLimit(size.width, size.height, factor);
  if (reason) throw Error(reason);
  const width = size.width * factor, height = size.height * factor;
  if (video && (Math.max(width, height) > 3840 || Math.min(width, height) > 2160))
    throw Error('Video output fits up to 3840 × 2160, or its portrait equivalent. Choose a smaller source or scale.');
  return { width, height };
}

async function withClip<T>(file: Blob, signal: AbortSignal, fn: (info: ClipInfo, video: HTMLVideoElement, times: number[], originalAudio?: AudioCopy) => T | Promise<T>) {
  signal.throwIfAborted();
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  video.preload = 'auto'; video.playsInline = true; video.muted = true;
  try {
    const ready = mediaEvent(video, 'loadeddata', signal);
    video.src = url;
    await ready;
    const track = await movieSource(file,signal);
    signal.throwIfAborted();
    if (!track) throw Error('Choose an MP4 with a readable video track so timing and sound can be kept.');
    const seconds = track.duration, frames = track.times.length;
    const info = { width: video.videoWidth, height: video.videoHeight, seconds, frames, fps: frames / seconds, audio: track.hasAudio };
    checkClip(info);
    return await fn(info, video, track.times, track.audio);
  } finally {
    video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url);
  }
}

export const inspectClip = (file: Blob, signal: AbortSignal) => withClip(file, signal, info => info);

export interface FramePass {
  size(info: ClipInfo): PixelSize;
  draw(output: CanvasRenderingContext2D, source: HTMLVideoElement, index: number, info: ClipInfo, time: number): Promise<void>;
}

/** The real-time recorder is unsuitable here. It would record model wait time. */
export function processClip(file: Blob, signal: AbortSignal, pass: FramePass) {
  return withClip(file, signal, async (info, video, times, originalAudio) => {
    const canvas = Object.assign(document.createElement('canvas'), pass.size(info));
    const output = canvas.getContext('2d', { willReadFrequently: true });
    if (!output) throw Error('This browser cannot draw a video. Try a smaller clip.');
    let sound: AudioBuffer | null = null;
    if (info.audio && !originalAudio) {
      try { sound = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer()); }
      catch { throw Error('This browser could not read the sound. Use an MP4 with AAC audio.'); }
      if (sound.numberOfChannels > 2) throw Error('Use a clip with mono or stereo sound.');
    }
    signal.throwIfAborted();
    const draw = async (part: number, time: number) => {
      // Variable-rate sources still follow their source timestamps. Seek into
      // a frame rather than to the boundary between two samples.
      const index = Math.round(part*(times.length-1));
      const middle = (times[index]! + (times[index + 1] ?? info.seconds)) / 2;
      if (Math.abs(middle - video.currentTime) > 1e-6) {
        const seek = mediaEvent(video, 'seeked', signal);
        video.currentTime = middle;
        await seek;
      }
      signal.throwIfAborted();
      await pass.draw(output, video, index, info, time);
      signal.throwIfAborted();
    };
    return writeMovie({ canvas, seconds: info.seconds, fps: info.fps, signal, draw, sound, frameTimes:times, originalAudio, preferOpus: true, requireFrameEncoding: true });
  });
}

export function enlargeClip(file: Blob, factor: 2 | 4, signal: AbortSignal, report: Progress) {
  const canvas = document.createElement('canvas');
  const source = canvas.getContext('2d', { willReadFrequently: true })!;
  return processClip(file, signal, {
    size(info) {
      canvas.width = info.width; canvas.height = info.height;
      return enlargedSize(info, factor, true);
    },
    async draw(output, video, index, { width, height, frames }) {
      source.drawImage(video, 0, 0, width, height);
      const label = 'Frame ' + (index + 1) + ' of ' + frames;
      const frame = await enlargeFrame(source.getImageData(0, 0, width, height), factor,
        (_part, words) => report(index / frames, label + ' · ' + words), signal);
      output.putImageData(new ImageData(frame.data, frame.w, frame.h), 0, 0);
      report((index + 1) / frames, label);
    }
  });
}
