import { openVideo, releaseVideo } from "@/components/av/frame-sampler";
import { activeAt, localVideo, progress, type Layer, type Stroke } from "./room";

function surface(width: number, height: number, previous?: HTMLCanvasElement) {
  const canvas = previous ?? document.createElement("canvas");
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const g = canvas.getContext("2d");
  if (!g) throw Error("A drawing surface isn't available in this browser.");
  g.clearRect(0, 0, width, height);
  return g;
}

export function paintMask(g: CanvasRenderingContext2D, strokes: Stroke[], color = "white") {
  const { width, height } = g.canvas;
  g.save();
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = g.fillStyle = color;
  for (const stroke of strokes) {
    g.lineWidth = Math.min(width, height) * stroke.width / 100;
    const start = stroke.points[0];
    if (!start) continue;
    g.beginPath();
    if (stroke.points.length === 1) {
      g.arc(start.x * width, start.y * height, g.lineWidth / 2, 0, Math.PI * 2);
      g.fill();
    } else {
      g.moveTo(start.x * width, start.y * height);
      for (const p of stroke.points.slice(1)) g.lineTo(p.x * width, p.y * height);
      g.stroke();
    }
  }
  g.restore();
}

async function seek(v: HTMLVideoElement, t: number) {
  if (Math.abs(v.currentTime - t) < 0.004 && v.readyState >= 2) return;
  await new Promise<void>((resolve, reject) => {
    const done = () => {
      window.clearTimeout(timeout);
      v.removeEventListener("seeked", done);
      if (v.readyState < 2 || v.seeking) reject(Error("A replacement frame did not load. Check the clip and try again."));
      else resolve();
    };
    const timeout = window.setTimeout(done, 5000);
    v.addEventListener("seeked", done);
    v.currentTime = Math.min(t, Math.max(0, v.duration - 0.02));
  });
}

/** The browser preview and MP4 exporter share one ordered compositing pass. */
export class RoomPainter {
  private work?: HTMLCanvasElement;
  private mask?: HTMLCanvasElement;
  private clips = new Map<string, Promise<HTMLVideoElement>>();

  async paint(canvas: HTMLCanvasElement, seconds: number, layers: Layer[]) {
    const { width: w, height: h } = canvas;
    const out = canvas.getContext("2d")!;
    for (const layer of layers) {
      if (!activeAt(layer, seconds)) continue;
      const g = surface(w, h, this.work);
      this.work = g.canvas;
      const phase = progress(layer, seconds);
      const a = layer.amount / 100;
      g.save();
      try {
        if (layer.type === "replace") {
          const src = layer.replacement;
          if (!localVideo(src)) throw Error("Add a saved replacement video.");
          if (!this.clips.has(src)) this.clips.set(src, openVideo(src));
          const clip = await this.clips.get(src)!;
          if (!Number.isFinite(clip.duration) || !clip.videoWidth) throw Error("The replacement could not be read.");
          await seek(clip, phase * clip.duration);
          const k = Math.max(w / clip.videoWidth, h / clip.videoHeight);
          const dw = clip.videoWidth * k, dh = clip.videoHeight * k;
          g.globalAlpha = Math.abs(a);
          g.drawImage(clip, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else {
          if (layer.type === "light" || layer.type === "mono") {
            if (!("filter" in g)) throw Error("Use a browser that supports video filters for this edit.");
            g.filter = layer.type === "light" ? "brightness(" + 2 ** a + ")" : "grayscale(" + Math.abs(a) + ")";
          }
          const smooth = phase * phase * (3 - 2 * phase);
          const scale = layer.type === "push" ? 1 + Math.abs(a) * (a < 0 ? 1 - smooth : smooth)
            : layer.type === "pan" ? 1 + 0.65 * Math.abs(a) : 1;
          const x = layer.type === "pan" ? (a < 0 ? 1 - smooth : smooth) : 0.5;
          g.drawImage(canvas, w * (1 - scale) * x, h * (1 - scale) / 2, w * scale, h * scale);
        }
      } finally {
        g.restore();
      }
      if (layer.mask.length) {
        const mask = surface(w, h, this.mask);
        this.mask = mask.canvas;
        paintMask(mask, layer.mask);
        g.globalCompositeOperation = "destination-in";
        g.drawImage(mask.canvas, 0, 0);
        g.globalCompositeOperation = "source-over";
      }
      out.drawImage(g.canvas, 0, 0);
    }
  }

  dispose() {
    for (const clip of this.clips.values()) void clip.then(releaseVideo, () => undefined);
    this.clips.clear();
    if (this.mask) this.mask.width = this.mask.height = 0;
    if (this.work) this.work.width = this.work.height = 0;
  }
}
