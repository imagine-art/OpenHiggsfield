import { getAsset, loadImage } from "../../core/assets.ts";
import { drawShot } from "../../core/camera.ts";
import type { Shot } from "../../core/model.ts";
import { positionAt } from "./timeline.ts";

interface Frame {
  shot: Shot;
  image: HTMLImageElement | null;
  video: HTMLVideoElement | null;
  url?: string;
}

async function load(shot: Shot): Promise<Frame> {
  const clip = shot.videoId ? await getAsset(shot.videoId) : undefined;
  if (clip) {
    const url = URL.createObjectURL(clip);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    const ready = await new Promise<boolean>((resolve) => {
      video.onloadeddata = () => resolve(true);
      video.onerror = () => resolve(false);
    });
    if (ready) return { shot, image: null, video, url };
    URL.revokeObjectURL(url);
  }
  return { shot, image: await loadImage(shot.imageId), video: null };
}

function paint(context: CanvasRenderingContext2D, frame: Frame, progress: number, caption: string) {
  const { width, height } = context.canvas;
  if (frame.video) {
    const { videoWidth, videoHeight } = frame.video;
    const fit = Math.max(width / videoWidth, height / videoHeight);
    context.drawImage(frame.video, (width - videoWidth * fit) / 2, (height - videoHeight * fit) / 2, videoWidth * fit, videoHeight * fit);
  } else drawShot(context, frame.image, frame.shot, progress);
  if (!caption) return;
  context.font = `${Math.round(height / 24)}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.fillStyle = "rgba(0,0,0,0.65)";
  context.fillRect(0, height * 0.86, width, height * 0.14);
  context.fillStyle = "#fff";
  context.fillText(caption, width / 2, height * 0.945, width * 0.94);
}

/** Plays the whole sequence on the canvas in real time. Resolves when it ends or is aborted. */
export async function play(context: CanvasRenderingContext2D, shots: Shot[], captions: boolean, signal: AbortSignal, onStart?: () => void) {
  const frames = await Promise.all(shots.map(load));
  try {
    if (signal.aborted) return;
    const durations = shots.map((s) => s.durationSec);
    await new Promise<void>((resolve) => {
      let start: number | undefined;
      let current = -1;
      const tick = (now: number) => {
        start ??= now;
        const position = positionAt(durations, (now - start) / 1000);
        if (!position || signal.aborted) return resolve();
        const frame = frames[position.index]!;
        if (position.index !== current) {
          frames[current]?.video?.pause();
          current = position.index;
          void frame.video?.play().catch(() => {});
        }
        paint(context, frame, position.progress, captions ? `${position.index + 1}. ${frame.shot.action || frame.shot.title}` : "");
        if (start === now) onStart?.();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  } finally {
    for (const frame of frames) {
      frame.video?.pause();
      if (frame.url) URL.revokeObjectURL(frame.url);
    }
  }
}
