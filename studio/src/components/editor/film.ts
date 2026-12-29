// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
/** Drawing and mixing for the editing room. The preview and the export use the same drawing code, so they match. */
import { clipAt, clipVolume, type Clip, type Edit, type MediaKind, type TransitionKind } from "./edit";
async function asset(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("A Library file is missing.");
  return response.blob();
}
export function lengthOfMedia(blob: Blob, kind: MediaKind): Promise<number> {
  return new Promise((resolve, reject) => {
    const el = document.createElement(kind === "audio" ? "audio" : "video");
    const url = URL.createObjectURL(blob);
    const done = (error?: string) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      if (error) reject(new Error(error));
      else resolve(el.duration);
    };
    const timer = setTimeout(() => done("That file did not open in time."), 15000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) done();
      else {
        // Browser recordings can hide their duration until we seek to the end.
        el.ondurationchange = () => {
          if (Number.isFinite(el.duration) && el.duration > 0) done();
        };
        el.currentTime = 1e7;
      }
    };
    el.onerror = () => done("This browser cannot open that file.");
    el.src = url;
  });
}
/** Keeps one player per clip, and one bitmap per picture. */
export class Pictures {
  layer?: HTMLCanvasElement;
  frame = 0;
  private videos = new Map<string, Promise<HTMLVideoElement | undefined>>();
  private sounds = new Map<string, Promise<HTMLAudioElement | undefined>>();
  private images = new Map<string, Promise<ImageBitmap | undefined>>();
  video(c: Clip) {
    let v = this.videos.get(c.id);
    if (!v) {
      v = Promise.resolve(c.assetId).then((url) => {
        if (!url) return undefined;
        const el = document.createElement("video");
        el.playsInline = true;
        el.preload = "auto";
        el.src = url;
        return new Promise<HTMLVideoElement | undefined>((r) => {
          el.onloadeddata = () => r(el);
          el.onerror = () => r(undefined);
        });
      });
      this.videos.set(c.id, v);
    }
    return v;
  }
  image(c: Clip) {
    let i = this.images.get(c.assetId);
    if (!i) {
      i = asset(c.assetId).then((b) => createImageBitmap(b)).catch(() => undefined);
      this.images.set(c.assetId, i);
    }
    return i;
  }
  private sound(c: Clip) {
    let s = this.sounds.get(c.id);
    if (!s) {
      s = Promise.resolve(c.assetId).then((url) => {
        if (!url) return undefined;
        const el = new Audio(url);
        el.preload = "auto";
        return el;
      });
      this.sounds.set(c.id, s);
    }
    return s;
  }
  /** Keeps players in step while the film runs. */
  play(e: Edit, t: number) {
    const follow = (p: Promise<HTMLMediaElement | undefined>, c: Clip, volume = c.volume) =>
      void p.then((el) => {
        if (!el) return;
        const inside = t >= c.start && t < c.start + c.length;
        if (!inside) {
          if (!el.paused) el.pause();
          return;
        }
        el.volume = volume;
        const want = c.from + t - c.start;
        if (Math.abs(el.currentTime - want) > (el.paused ? 0.02 : 0.3)) el.currentTime = want;
        if (el.paused) void el.play().catch(() => {});
      });
    for (const [i, c] of e.clips.entries())
      if (c.kind === "video" && t > c.start - 1.5 && t < c.start + c.length + 0.5) follow(this.video(c), c, clipVolume(e, i, t));
    for (const c of e.sounds) follow(this.sound(c), c);
  }
  async pauseAll() {
    for (const p of [...this.videos.values(), ...this.sounds.values()]) (await p)?.pause();
  }
  dispose() {
    void this.pauseAll();
    for (const image of this.images.values()) void image.then((bitmap) => bitmap?.close());
    this.videos.clear();
    this.sounds.clear();
    this.images.clear();
  }
}
const seekTo = (v: HTMLVideoElement, t: number) =>
  new Promise<void>((resolve) => {
    if (Math.abs(v.currentTime - t) < 0.012 && v.readyState >= 2) return resolve();
    const timer = setTimeout(done, 3000);
    function done() {
      clearTimeout(timer);
      v.removeEventListener("seeked", done);
      resolve();
    }
    v.addEventListener("seeked", done);
    v.currentTime = Math.min(t, Math.max(0, v.duration - 0.03));
  });
type Context = CanvasRenderingContext2D;
type Paint = (g: Context) => void;
async function picture(c: Clip | undefined, t: number, pictures: Pictures, exact: boolean): Promise<Paint> {
  let source: CanvasImageSource | undefined;
  let w = 0;
  let h = 0;
  if (c?.kind === "video") {
    const v = await pictures.video(c);
    if (v) {
      if (exact) await seekTo(v, c.from + t - c.start);
      source = v;
      w = v.videoWidth;
      h = v.videoHeight;
    }
  } else if (c) {
    const image = await pictures.image(c);
    if (image) {
      source = image;
      w = image.width;
      h = image.height;
    }
  }
  return (g) => {
    const { width: W, height: H } = g.canvas;
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    if (!source || !w) return;
    const fit = Math.min(W / w, H / h);
    const fill = Math.max(W / w, H / h);
    const k = fill / fit < 1.08 ? fill : fit;
    g.drawImage(source, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
  };
}
function blend(g: Context, pictures: Pictures, a: Paint, b: Paint, kind: TransitionKind, p: number) {
  const { width: w, height: h } = g.canvas;
  // Composite the entire incoming frame, including black bars and transparent areas.
  const layer = (pictures.layer ??= document.createElement("canvas"));
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  const scratch = layer.getContext("2d")!;
  const zoom = (k: number) => {
    g.translate(w / 2, h / 2);
    g.scale(k, k);
    g.translate(-w / 2, -h / 2);
  };
  g.save();
  if (kind === "black") {
    (p < 0.5 ? a : b)(g);
    g.globalAlpha = 1 - Math.abs(2 * p - 1);
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
  } else {
    g.save();
    if (kind === "push") g.translate(-Math.round(w * p), 0);
    if (kind === "zoom") zoom(1 + p * 0.4);
    a(g);
    g.restore();
    b(scratch);
    if (kind === "slide" || kind === "push") g.translate(w - Math.round(w * p), 0);
    else if (kind === "fade" || kind === "zoom" || kind === "blur") {
      g.globalAlpha = p;
      if (kind === "zoom") zoom(1.4 - p * 0.4);
    } else {
      const horizontal = kind === "left" || kind === "right";
      g.beginPath();
      g.rect(kind === "left" ? w * (1 - p) : 0, kind === "up" ? h * (1 - p) : 0, horizontal ? w * p : w, horizontal ? h : h * p);
      g.clip();
    }
    g.drawImage(layer, 0, 0);
    if (kind === "blur" && p > 0 && p < 1) {
      const radius = (Math.sin(Math.PI * p) * Math.min(w, h)) / 32;
      g.globalAlpha = 1;
      if (typeof scratch.filter === "string") {
        scratch.filter = `blur(${radius}px)`;
        scratch.drawImage(g.canvas, 0, 0);
        scratch.filter = "none";
        g.drawImage(layer, 0, 0);
      } else {
        const scale = 1 + radius;
        scratch.drawImage(g.canvas, 0, 0, w / scale, h / scale);
        g.drawImage(layer, 0, 0, w / scale, h / scale, 0, 0, w, h);
      }
    }
  }
  g.restore();
}

function drawCaptions(g: Context, e: Edit, t: number) {
  const active = e.captions?.filter((c) => c.text.trim() && t >= c.start && t < c.start + c.length);
  if (!active?.length) return 0;
  const { width: w, height: h } = g.canvas;
  const style = e.captionStyle ?? "box";
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const size = Math.min(w, h) * 0.06;
  g.font = `700 ${size}px sans-serif`;
  const lines: string[] = [];
  for (const cue of active)
    for (const line of cue.text.split("\n")) {
      let row = "";
      for (const word of line.trim().split(/\s+/)) {
        const next = row ? row + " " + word : word;
        if (row && g.measureText(next).width > w * 0.86) {
          lines.push(row);
          row = word;
        } else row = next;
      }
      lines.push(row);
    }
  const lineHeight = size * 1.32;
  const block = lines.length * lineHeight;
  const scale = Math.min(1, (h * 0.8) / block);
  g.translate(w / 2, h * 0.93);
  g.scale(scale, scale);
  lines.forEach((line, i) => {
    const y = (i + 0.5) * lineHeight - block;
    const width = Math.min(w * 0.86, g.measureText(line).width) + size * 0.66;
    if (style === "box") {
      g.fillStyle = "#000c";
      g.fillRect(-width / 2, y - lineHeight / 2, width, lineHeight + 0.5);
    } else {
      g.lineWidth = size * 0.13;
      g.strokeStyle = "#000";
      g.strokeText(line, 0, y, w * 0.86);
    }
    g.fillStyle = style === "yellow" ? "#ffdf52" : "#fff";
    g.fillText(line, 0, y, w * 0.86);
  });
  g.restore();
  return block * scale;
}
/** Draws one moment. Both players seek to their own source time before a frame is exported. */
export async function drawFrame(canvas: HTMLCanvasElement, e: Edit, t: number, pictures: Pictures, exact: boolean): Promise<void> {
  const frame = ++pictures.frame;
  const g = canvas.getContext("2d")!;
  const { width: W, height: H } = canvas;
  const last = e.clips.at(-1);
  const c = clipAt(e, t) ?? (last && Math.abs(t - last.start - last.length) < 0.001 ? last : undefined);
  const next = c?.transition && e.clips[e.clips.indexOf(c) + 1];
  const incoming = next && t >= next.start ? next : undefined;
  const [a, b] = await Promise.all([picture(c, t, pictures, exact), picture(incoming, t, pictures, exact)]);
  if (frame !== pictures.frame) return;
  if (c?.transition && incoming) blend(g, pictures, a, b, c.transition.kind, Math.min(1, (t - incoming.start) / c.transition.length));
  else a(g);
  const captions = drawCaptions(g, e, t);
  for (const title of e.titles) {
    if (t < title.start || t >= title.start + title.length) continue;
    const fade = Math.min(1, (t - title.start) / 0.25, (title.start + title.length - t) / 0.25);
    const size = Math.round(Math.min(W, H) * 0.085);
    g.save();
    g.globalAlpha = Math.max(0, fade);
    g.font = `700 ${size}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.fillStyle = "#fff";
    g.shadowColor = "rgba(0,0,0,.7)";
    g.shadowBlur = size * 0.4;
    const lines = title.text.split("\n").flatMap((line) => {
      const out: string[] = [];
      let now = "";
      for (const word of line.split(" ")) {
        const next = now ? `${now} ${word}` : word;
        if (now && g.measureText(next).width > W * 0.86) {
          out.push(now);
          now = word;
        } else now = next;
      }
      return [...out, now];
    });
    lines.forEach((line, i) => g.fillText(line, W / 2, H * 0.86 - captions - (lines.length - 1 - i) * size * 1.12));
    g.restore();
  }
}
/** Puts the sound of clips and the sound track into one recording. */
export async function mixSound(e: Edit, seconds: number, speech = false): Promise<AudioBuffer | null> {
  const heard = [...e.clips.filter((c) => c.kind === "video"), ...e.sounds].filter((c) => c.volume > 0);
  if (!heard.length) return null;
  const rate = speech ? 16000 : 48000;
  const mix = new OfflineAudioContext(speech ? 1 : 2, Math.ceil(seconds * rate), rate);
  let any = false;
  const files = new Map<string, AudioBuffer | null>();
  for (const c of heard) {
    if (!files.has(c.assetId)) {
      const blob = await asset(c.assetId);
      files.set(c.assetId, blob ? await mix.decodeAudioData(await blob.arrayBuffer()).catch(() => null) : null);
    }
    const buffer = files.get(c.assetId);
    if (!buffer && c.kind === "audio") throw new Error("A sound file could not be read. Replace it or mute it.");
    if (!buffer || c.from >= buffer.duration) continue;
    any = true;
    const s = mix.createBufferSource();
    const v = mix.createGain();
    s.buffer = buffer;
    const i = e.clips.indexOf(c);
    const enter = e.clips[i - 1]?.transition?.length;
    const leave = c.transition?.length;
    v.gain.setValueAtTime(enter ? 0 : c.volume, c.start);
    if (enter) v.gain.linearRampToValueAtTime(c.volume, c.start + enter);
    if (leave) {
      if (!enter || c.length - leave > enter + 1e-6) v.gain.setValueAtTime(c.volume, c.start + c.length - leave);
      v.gain.linearRampToValueAtTime(0, c.start + c.length);
    }
    s.connect(v).connect(mix.destination);
    s.start(c.start, c.from, c.length);
  }
  return any ? mix.startRendering() : null;
}
