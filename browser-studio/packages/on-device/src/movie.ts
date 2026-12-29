/**
 * Writes a video file from a canvas. The frame-by-frame way started as recorder.js of massless (MIT, see vendor);
 * sound and the shared fallback were added here.
 */
import { MovieParts } from './movie-parts.ts';
import type { AudioCopy } from './movie-source.ts';

export interface Movie {
  canvas: HTMLCanvasElement; seconds: number; fps?: number; bitrate?: number; pq?: boolean; preferOpus?: boolean;
  /** Offline processing must encode every frame, even when rendering is slower than playback. */
  requireFrameEncoding?: boolean;
  /** Optional presentation times and AAC packets for an unretimed source. */
  frameTimes?: number[];
  originalAudio?: AudioCopy;
  /** Draws one moment. `t` runs from 0 to 1. */
  draw(t: number, seconds: number): void | Promise<void>;
  sound?: AudioBuffer | null; onProgress?: (fraction: number) => void; signal?: AbortSignal;
}
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42002a', 'avc1.42001f', 'avc1.640033', 'avc1.640034'];
const breathe = () => new Promise<void>((resolve) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); resolve(); }; c.port2.postMessage(0); });
/** Video files need even sides. */
export const movieSize = (aspect: number, long: number) => { const even = (v: number) => Math.max(2, Math.round(v / 2) * 2); return aspect >= 1 ? { width: even(long), height: even(long / aspect) } : { width: even(long * aspect), height: even(long) }; };

async function videoSettings(width: number, height: number, fps: number, bitrate: number) {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
  }
  return null;
}
async function soundSettings(sound: AudioBuffer, preferOpus?: boolean) {
  if (typeof AudioEncoder === 'undefined') return null;
  const codecs = [['mp4a.40.2', 'aac'], ['opus', 'opus']] as const;
  // Opus carries its encoder delay in dOps. Repeated AAC exports can
  // accumulate priming samples in players that lack MP4 edit lists.
  const opus = preferOpus && document.createElement('audio').canPlayType('audio/mp4; codecs="opus"');
  for (const [codec, name] of opus ? codecs.toReversed() : codecs) {
    const config = { codec, sampleRate: sound.sampleRate, numberOfChannels: sound.numberOfChannels, bitrate: 160_000 };
    if ((await AudioEncoder.isConfigSupported(config).catch(() => null))?.supported) return { config, name };
  }
  return null;
}

export async function writeMovie({ canvas, seconds, fps = 24, bitrate = 10_000_000, pq, preferOpus, requireFrameEncoding, frameTimes, originalAudio, draw, sound, onProgress, signal }: Movie): Promise<Blob> {
  const stop = () => { if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError'); };
  stop();
  if (sound && originalAudio) throw Error('Choose either the edited soundtrack or the original audio.');
  if (frameTimes && (frameTimes[0] !== 0 || frameTimes.some((t, i) => !Number.isFinite(t) || t >= seconds || (i && t <= frameTimes[i - 1]!))))
    throw Error('Could not read the original frame timing. Try a different copy of this video.');
  const hdr = pq ? await import('./hdr.ts') : undefined;
  const config = hdr ? {
    codec: 'vp09.02.51.10.01.09.16.09.00', width:canvas.width, height:canvas.height, bitrate, framerate:fps
  } : await videoSettings(canvas.width, canvas.height, fps, bitrate);
  const audio = sound ? await soundSettings(sound,preferOpus) : null;
  if (hdr && (!config || typeof VideoEncoder === 'undefined' || !(await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported || (sound && !audio)))
    throw Error('This browser cannot encode a 10-bit PQ video. Try the latest Chrome on a computer.');
  if ((requireFrameEncoding || frameTimes || originalAudio) && (!config || (sound && !audio))) throw Error('This browser cannot export processed frames. Try Chrome or Edge on a computer.');
  if (!config || (sound && !audio)) return inRealTime({ canvas, seconds, fps, draw, ...(sound ? { sound } : {}), ...(onProgress ? { onProgress } : {}), ...(signal ? { signal } : {}) });
  const { Muxer, ArrayBufferTarget, StreamTarget } = await import('mp4-muxer');
  const parts = !hdr && seconds >= 30 ? new MovieParts() : undefined;
  const target = parts ? new StreamTarget({ chunked: true, chunkSize: 2 * 1024 * 1024, onData: (data, position) => parts.write(data, position) }) : new ArrayBufferTarget();
  // mp4-muxer accepts an integer timescale here. For fractional rates leave
  // its finer default timescale in place and use the actual frame timestamps.
  const muxer = new Muxer({ target, fastStart: parts ? false : 'in-memory',
    video: { codec: hdr ? 'vp9' : 'avc', width: canvas.width, height: canvas.height, ...(!frameTimes && Number.isInteger(fps) ? { frameRate: fps } : {}) },
    ...(originalAudio ? { audio: { codec: 'aac' as const, sampleRate: originalAudio.sampleRate, numberOfChannels: originalAudio.numberOfChannels } } : {}),
    ...(sound && audio ? { audio: { codec: audio.name, sampleRate: sound.sampleRate, numberOfChannels: sound.numberOfChannels } } : {}) });
  let failed: unknown;
  const encoder = new VideoEncoder({ output: (chunk, meta) => {
    try { muxer.addVideoChunk(chunk, meta); } catch (error) { failed = error; }
  }, error: (e) => { failed = e; } }); encoder.configure(config);
  // Asked for only after the first drawing: asking earlier would turn a plain 2D canvas into a WebGL one.
  let gl: WebGL2RenderingContext | null | undefined; const pixel = new Uint8Array(4); const total = frameTimes?.length ?? Math.max(2, Math.round(seconds * fps));
  try {
    for (let n = 0; n < total; n++) {
      stop(); if (failed) throw failed;
      const at = frameTimes?.[n] ?? n / fps;
      await draw(n / Math.max(1, total - 1), at);
      stop();
      gl ??= canvas.getContext('webgl2');
      if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits until the frame is really drawn
      const timestamp = Math.round(at * 1e6);
      const timing = { timestamp, duration: frameTimes ? Math.round((frameTimes[n + 1] ?? seconds) * 1e6) - timestamp : Math.round(1e6 / fps) };
      const { width, height } = canvas;
      const frame = hdr
        ? new VideoFrame(hdr.toPQ(canvas.getContext('2d')!.getImageData(0, 0, width, height).data, width, height), {
          // The DOM declarations predate the WebCodecs 10-bit and BT.2020 additions.
          ...timing, format:'I420P10' as VideoPixelFormat, codedWidth:width, codedHeight:height,
          colorSpace:hdr.hdrColor as unknown as VideoColorSpaceInit
        })
        : new VideoFrame(canvas, timing);
      try { encoder.encode(frame, { keyFrame: n % Math.round(fps * 2) === 0 }); } finally { frame.close(); }
      while (encoder.encodeQueueSize > 6) { stop(); if (failed) throw failed; await breathe(); }
      if (n % 4 === 0) { onProgress?.(n / total); await breathe(); }
    }
    await encoder.flush(); if (failed) throw failed;
  } finally { if (encoder.state !== 'closed') encoder.close(); }
  if (originalAudio) {
    const { sampleRate, numberOfChannels, description } = originalAudio;
    let copied = false;
    for await (const packet of originalAudio.packets(signal)) {
      stop();
      muxer.addAudioChunkRaw(packet.bytes, 'key', packet.timestamp, packet.duration,
        copied ? undefined : { decoderConfig: { codec: 'mp4a.40.2', sampleRate, numberOfChannels, description } });
      copied = true;
    }
    if (!copied) throw Error('The original audio could not be saved. Try another video.');
  } else if (sound && audio) {
    const voice = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { failed = e; } }); voice.configure(audio.config);
    const channels = Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c)); const length = Math.min(sound.length, Math.round(seconds * sound.sampleRate)); const step = 4096;
    try {
      for (let at = 0; at < length; at += step) {
        stop();
        const frames = Math.min(step, length - at); const planar = new Float32Array(frames * channels.length); channels.forEach((c, i) => planar.set(c.subarray(at, at + frames), i * frames));
        const data = new AudioData({ format: 'f32-planar', sampleRate: sound.sampleRate, numberOfFrames: frames, numberOfChannels: channels.length, timestamp: Math.round((at * 1e6) / sound.sampleRate), data: planar });
        try { voice.encode(data); } finally { data.close(); }
        while (voice.encodeQueueSize > 12) { stop(); if (failed) throw failed; await breathe(); }
      }
      await voice.flush(); if (failed) throw failed;
    } finally { if (voice.state !== 'closed') voice.close(); }
  }
  stop();
  muxer.finalize();
  let result: Blob;
  if (target instanceof ArrayBufferTarget) {
    hdr?.labelPQ(target.buffer);
    result = new Blob([target.buffer], { type: 'video/mp4' });
  } else result = parts!.finish();
  onProgress?.(1);
  return result;
}

/** For browsers without a frame encoder: plays it once and records what is on the canvas. */
async function inRealTime({ canvas, seconds, fps = 24, draw, sound, onProgress, signal }: Movie): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) throw new Error('This browser cannot save video. Try the newest Chrome, Edge or Safari.');
  const type = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)); const stream = canvas.captureStream(fps);
  const audio = sound ? new AudioContext() : null; const source = audio?.createBufferSource();
  if (audio && source && sound) { const out = audio.createMediaStreamDestination(); source.buffer = sound; source.connect(out); out.stream.getAudioTracks().forEach((track) => stream.addTrack(track)); }
  const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 10_000_000 }); const parts: Blob[] = []; recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const ended = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); }); await draw(0, 0); recorder.start(); source?.start(); const start = performance.now();
  await new Promise<void>((resolve, reject) => { const step = async (now: number) => { try { const at = Math.min(seconds, (now - start) / 1000); await draw(at / seconds, at); onProgress?.(at / seconds); if (at >= seconds || signal?.aborted) resolve(); else requestAnimationFrame(step); } catch (e) { reject(e as Error); } }; requestAnimationFrame(step); });
  recorder.stop(); await ended; stream.getTracks().forEach((t) => t.stop()); void audio?.close();
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  return new Blob(parts, { type: recorder.mimeType || type || 'video/webm' });
}
