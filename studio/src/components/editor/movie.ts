// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { breathe } from "@/components/cinema/video-encode";
/**
 * Writes a video file from a canvas. The frame-by-frame way started as recorder.js of massless (MIT, see CREDITS.md);
 * sound and the shared fallback were added here.
 */
export interface Movie {
  canvas: HTMLCanvasElement;
  seconds: number;
  fps?: number;
  /** Draws one moment. `t` runs from 0 to 1. */
  draw(t: number, seconds: number): void | Promise<void>;
  sound?: AudioBuffer | null;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}
const CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42002a", "avc1.42001f"];
/** Video files need even sides. */
export const movieSize = (aspect: number, long: number) => {
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return aspect >= 1 ? { width: even(long), height: even(long / aspect) } : { width: even(long * aspect), height: even(long) };
};

async function videoSettings(width: number, height: number, fps: number) {
  if (typeof VideoEncoder === "undefined") return null;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = { codec, width, height, bitrate: 10_000_000, framerate: fps, avc: { format: "avc" } };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
  }
  return null;
}
async function soundSettings(sound: AudioBuffer) {
  if (typeof AudioEncoder === "undefined") return null;
  for (const [codec, name] of [
    ["mp4a.40.2", "aac"],
    ["opus", "opus"],
  ] as const) {
    const config = { codec, sampleRate: sound.sampleRate, numberOfChannels: sound.numberOfChannels, bitrate: 160_000 };
    if ((await AudioEncoder.isConfigSupported(config).catch(() => null))?.supported) return { config, name };
  }
  return null;
}

export async function writeMovie({ canvas, seconds, fps = 24, draw, sound, onProgress, signal }: Movie): Promise<Blob> {
  const stop = () => {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
  };
  const config = await videoSettings(canvas.width, canvas.height, fps);
  const audio = sound ? await soundSettings(sound) : null;
  if (!config || (sound && !audio))
    return inRealTime({ canvas, seconds, fps, draw, ...(sound ? { sound } : {}), ...(onProgress ? { onProgress } : {}), ...(signal ? { signal } : {}) });
  const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    fastStart: "in-memory",
    video: { codec: "avc", width: canvas.width, height: canvas.height, frameRate: fps },
    ...(sound && audio ? { audio: { codec: audio.name, sampleRate: sound.sampleRate, numberOfChannels: sound.numberOfChannels } } : {}),
  });
  let failed: unknown;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (e) {
        failed = e;
      }
    },
    error: (e) => {
      failed = e;
    },
  });
  encoder.configure(config);
  // Asked for only after the first drawing: asking earlier would turn a plain 2D canvas into a WebGL one.
  let gl: WebGL2RenderingContext | null | undefined;
  const pixel = new Uint8Array(4);
  const total = Math.max(2, Math.round(seconds * fps));
  try {
    for (let n = 0; n < total; n++) {
      stop();
      if (failed) throw failed;
      await draw(n / (total - 1), n / fps);
      gl ??= canvas.getContext("webgl2");
      if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits until the frame is really drawn
      const frame = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: n % (fps * 2) === 0 });
      frame.close();
      while (encoder.encodeQueueSize > 6) await breathe();
      if (n % 4 === 0) {
        onProgress?.(n / total);
        await breathe();
      }
    }
    await encoder.flush();
    if (failed) throw failed;
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
  if (sound && audio) {
    // Some encoders include priming samples and start at a negative timestamp.
    let first: number | undefined;
    const voice = new AudioEncoder({
      output: (chunk, meta) => {
        first ??= chunk.timestamp;
        try {
          muxer.addAudioChunk(chunk, meta, chunk.timestamp - first);
        } catch (e) {
          failed = e;
        }
      },
      error: (e) => {
        failed = e;
      },
    });
    voice.configure(audio.config);
    const channels = Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c));
    const length = Math.min(sound.length, Math.round(seconds * sound.sampleRate));
    const step = 4096;
    try {
      for (let at = 0; at < length; at += step) {
        stop();
        const frames = Math.min(step, length - at);
        const planar = new Float32Array(frames * channels.length);
        channels.forEach((c, i) => planar.set(c.subarray(at, at + frames), i * frames));
        const data = new AudioData({
          format: "f32-planar",
          sampleRate: sound.sampleRate,
          numberOfFrames: frames,
          numberOfChannels: channels.length,
          timestamp: Math.round((at * 1e6) / sound.sampleRate),
          data: planar,
        });
        voice.encode(data);
        data.close();
      }
      await voice.flush();
    } finally {
      if (voice.state !== "closed") voice.close();
    }
    if (failed) throw failed;
  }
  stop();
  muxer.finalize();
  onProgress?.(1);
  return new Blob([target.buffer], { type: "video/mp4" });
}

/** For browsers without a frame encoder: plays it once and records what is on the canvas. */
async function inRealTime({ canvas, seconds, fps = 24, draw, sound, onProgress, signal }: Movie): Promise<Blob> {
  if (typeof MediaRecorder === "undefined" || !canvas.captureStream) throw new Error("This browser cannot save video. Try the newest Chrome, Edge or Safari.");
  const type = "video/mp4";
  if (!MediaRecorder.isTypeSupported(type)) throw new Error("This browser cannot export MP4. Try Chrome or Safari.");
  const stream = canvas.captureStream(fps);
  const audio = sound ? new AudioContext() : null;
  const source = audio?.createBufferSource();
  try {
    if (audio && source && sound) {
      const out = audio.createMediaStreamDestination();
      source.buffer = sound;
      source.connect(out);
      out.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    }
    const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 10_000_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    const ended = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    await draw(0, 0);
    recorder.start();
    source?.start();
    const start = performance.now();
    await new Promise<void>((resolve, reject) => {
      const step = async (now: number) => {
        try {
          const at = Math.min(seconds, (now - start) / 1000);
          await draw(at / seconds, at);
          onProgress?.(at / seconds);
          if (at >= seconds || signal?.aborted) resolve();
          else requestAnimationFrame(step);
        } catch (e) {
          reject(e as Error);
        }
      };
      requestAnimationFrame(step);
    });
    recorder.stop();
    await ended;
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    return new Blob(parts, { type });
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    void audio?.close();
  }
}
