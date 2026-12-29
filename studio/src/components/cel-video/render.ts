import { addClip, changeClip, newEdit } from "@/components/editor/edit";
import { drawFrame, mixSound, Pictures } from "@/components/editor/film";
import { movieSize, writeMovie } from "@/components/editor/movie";
import { probeUrl } from "@/lib/media-probe";
import { inkPixels, palette, readPlan, type CelPlan } from "./cel";

export async function brushes(plan: CelPlan, signal: AbortSignal) {
  const samples: Uint8ClampedArray[] = [];
  if (plan.references.length) {
    const canvas = Object.assign(document.createElement("canvas"), { width: 48, height: 48 });
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    for (const url of plan.references) {
      const response = await fetch(url, { signal, redirect: "error" });
      if (!response.ok) throw new Error("A reference is missing. Remove it or choose another picture.");
      const image = await createImageBitmap(await response.blob(), { resizeWidth: 48, resizeHeight: 48 });
      try {
        g.clearRect(0, 0, 48, 48);
        g.drawImage(image, 0, 0, 48, 48);
        samples.push(g.getImageData(0, 0, 48, 48).data);
      } finally { image.close(); }
    }
  }
  const colors = palette(plan.look, samples);
  return function draw(canvas: HTMLCanvasElement, seconds: number) {
    const { width, height } = canvas;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    const frame = g.getImageData(0, 0, width, height);
    inkPixels(frame.data, width, colors, plan.look === 2);
    g.putImageData(frame, 0, 0);
    if (!plan.rays) return;
    g.save();
    g.translate(width / 2, height / 2);
    g.scale(width / 2, height / 2);
    g.fillStyle = "#fff6dd99";
    for (let i = 0; i < 33; i++) {
      const angle = i * 2.398;
      const x = Math.cos(angle), y = Math.sin(angle);
      const outer = 1 / Math.max(Math.abs(x), Math.abs(y));
      const inset = 0.11 + 0.14 * (1 + Math.sin(i * 2.13 + seconds * 9));
      g.beginPath();
      g.moveTo(outer * (x - 0.008 * y), outer * (y + 0.008 * x));
      g.lineTo(outer * (x + 0.008 * y), outer * (y - 0.008 * x));
      g.lineTo(outer * (1 - inset) * x, outer * (1 - inset) * y);
      g.fill();
    }
    g.restore();
  };
}

/** Use the Editor's frame seeker, audio mix and MP4 encoder. No inference or remote processor. */
export async function renderCel(input: CelPlan, signal: AbortSignal, onProgress: (v: number) => void) {
  const plan = readPlan(input);
  if (!plan?.video || !plan.range) throw new Error("Select a clip of up to 44 seconds.");
  const { video, sound, range } = plan;
  const seconds = range.endTime - range.startTime;
  const pictures = new Pictures();
  const canvas = document.createElement("canvas");
  try {
    const info = await probeUrl(video);
    signal.throwIfAborted();
    const source = addClip(newEdit(), { kind: "video", assetId: video, full: range.endTime, length: seconds, name: "Original" });
    let doc = changeClip(source, source.clips[0].id, { from: range.startTime, volume: sound === "original" ? 1 : 0 });
    const player = await pictures.video(doc.clips[0]);
    if (!player?.videoWidth || !player.videoHeight || range.endTime > player.duration + 0.05) {
      throw new Error("Choose a readable MP4 or shorten the end time.");
    }
    const ratio = player.videoWidth / player.videoHeight;
    const longSide = Math.round(plan.size * Math.max(ratio, 1 / ratio));
    if (longSide > 2560) throw new Error("Use 480p or crop the video to a less extreme shape.");
    Object.assign(canvas, movieSize(ratio, longSide));
    canvas.getContext("2d", { willReadFrequently: true });
    if (sound !== "original" && sound !== "silent") {
      doc = addClip(doc, { kind: "audio", assetId: sound, name: "Recording", full: seconds, length: seconds });
    }
    const skip = sound === "silent" || (sound === "original" && info?.hasAudio === false);
    const track = skip ? null : await mixSound(doc, seconds);
    if (!skip && !track && (info?.hasAudio || sound !== "original")) throw new Error("Choose a different recording or select Silent.");
    signal.throwIfAborted();
    const paint = await brushes(plan, signal);
    const file = await writeMovie({
      canvas, seconds, signal, sound: track, fps: Math.min(24, Math.max(1, Math.round(info?.fps ?? 24))),
      onProgress, draw: async (_, t) => {
        await drawFrame(canvas, doc, t, pictures, true);
        paint(canvas, t);
      },
    });
    if (file.size > 200 * 1024 * 1024) throw new Error("Choose a shorter clip or a smaller output size.");
    return new File([file], "Cel-video.mp4", { type: "video/mp4" });
  } finally {
    pictures.dispose();
    canvas.width = canvas.height = 0;
  }
}
