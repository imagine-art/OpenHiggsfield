/** Puts two to four clips next to each other in one video, started together so they can be compared. */
import { mediaEvent } from './convert.ts';
import { showFrame } from './frames.ts';
import { audioForMix, movieSource } from './movie-source.ts';
import { writeMovie } from './movie.ts';
import type { Progress } from './stage.ts';

export type GridLayout = 'row' | 'column' | 'grid';
/** What a clip does when it is over before the others: keep its last picture, start again, or end the whole video. */
export type GridEnd = 'hold' | 'repeat' | 'stop';
export interface GridClip { blob: Blob; name: string; /** Seconds to skip at the start. */ from: number }
export interface GridSettings { layout: GridLayout; fill: boolean; end: GridEnd; /** The clip that is heard. */ sound?: number }
export interface GridCell { x: number; y: number; width: number; height: number }
export interface GridPlan { width: number; height: number; cells: GridCell[] }
const LONGEST = 1920, SECONDS = 60, FPS = 30;
const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);

/** Equal cells with the shape of the first clip. The longer side of the whole video is at most 1920 pixels. */
export function planGrid(count: number, layout: GridLayout, ratio: number, longest = LONGEST): GridPlan {
  if (count < 2 || count > 4) throw Error('Choose two to four clips.');
  const columns = layout === 'row' ? count : layout === 'column' ? 1 : 2, rows = Math.ceil(count / columns);
  const gap = even(longest / 240);
  // The largest cell whose row and column both fit.
  const width = even(Math.min((longest - gap * (columns - 1)) / columns, (longest - gap * (rows - 1)) / rows * ratio) - 1), height = even(width / ratio);
  const cells = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns), inRow = Math.min(columns, count - row * columns);
    // A third clip in a 2 × 2 grid sits in the middle of its row.
    return { x: even((columns - inRow) * (width + gap) / 2) * +(inRow < columns) + i % columns * (width + gap), y: row * (height + gap), width, height };
  });
  return { width: columns * width + (columns - 1) * gap, height: rows * height + (rows - 1) * gap, cells };
}

/** How long the video runs, and where clip `i` is at a moment of it. */
export function gridSeconds(lengths: readonly number[], end: GridEnd) {
  return Math.min(SECONDS, (end === 'stop' ? Math.min : Math.max)(...lengths));
}
export function gridMoment(seconds: number, length: number, end: GridEnd) {
  return end === 'repeat' ? seconds % length : Math.min(seconds, length);
}

type Drawing = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Shared by the preview and the export, so they look the same. */
export function drawGrid(g: Drawing, plan: GridPlan, clips: readonly { picture?: HTMLVideoElement; name: string }[], fill: boolean) {
  g.fillStyle = '#000'; g.fillRect(0, 0, plan.width, plan.height);
  g.imageSmoothingQuality = 'high';
  plan.cells.forEach((cell, i) => {
    const { picture, name } = clips[i]!;
    g.save();
    g.beginPath(); g.rect(cell.x, cell.y, cell.width, cell.height); g.clip();
    g.fillStyle = '#15171b'; g.fillRect(cell.x, cell.y, cell.width, cell.height);
    if (picture?.videoWidth && picture.readyState >= 2) {
      const scale = (fill ? Math.max : Math.min)(cell.width / picture.videoWidth, cell.height / picture.videoHeight);
      const w = picture.videoWidth * scale, h = picture.videoHeight * scale;
      g.drawImage(picture, cell.x + (cell.width - w) / 2, cell.y + (cell.height - h) / 2, w, h);
    }
    if (name.trim()) {
      const size = Math.max(12, Math.round(Math.sqrt(cell.width * cell.height) * .055)), pad = Math.round(size * .6);
      g.font = `600 ${size}px Inter, system-ui, sans-serif`; g.textBaseline = 'middle'; g.direction = 'ltr';
      let words = name.trim(); const room = cell.width - 4 * pad;
      if (g.measureText(words).width > room) {
        const letters = Array.from(words);
        while (letters.length > 1 && g.measureText(letters.join('') + '…').width > room) letters.pop();
        words = letters.join('').trimEnd() + '…';
      }
      const wide = g.measureText(words).width + 2 * pad, tall = size * 1.9, y = cell.y + cell.height - pad - tall;
      g.fillStyle = '#000000a8'; g.beginPath(); g.roundRect(cell.x + pad, y, wide, tall, tall / 3); g.fill();
      g.fillStyle = '#fff'; g.fillText(words, cell.x + 2 * pad, y + tall / 2);
    }
    g.restore();
  });
}

interface Opened { video: HTMLVideoElement; url: string; seconds: number; length: number; from: number; times?: number[] }
async function open({ blob, name, from }: GridClip, signal: AbortSignal): Promise<Opened> {
  const video = document.createElement('video'), url = URL.createObjectURL(blob);
  video.preload = 'auto'; video.playsInline = true; video.muted = true;
  try {
    const ready = mediaEvent(video, 'loadeddata', signal);
    video.src = url;
    await ready;
    const source = await movieSource(blob, signal), seconds = source?.duration ?? video.duration;
    if (!Number.isFinite(seconds) || !video.videoWidth) throw Error(`Could not read ${name || 'a clip'}. Use an MP4.`);
    if (seconds - from < .1) throw Error(`${name || 'A clip'} is over before its start time. Choose an earlier start.`);
    return { video, url, seconds, from, length: seconds - from, times: source?.times };
  } catch (error) { close({ video, url }); throw error; }
}
function close({ video, url }: Pick<Opened, 'video' | 'url'>) { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }

async function soundOf(clip: GridClip, { from, seconds: until }: Opened, seconds: number, end: GridEnd, signal: AbortSignal) {
  const track = await audioForMix(clip.blob, signal);
  if (!track) throw Error(`${clip.name || 'That clip'} has no sound. Choose another, or No sound.`);
  const mix = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000);
  let buffer: AudioBuffer;
  try { buffer = await mix.decodeAudioData(track.bytes); }
  catch { throw Error(`Could not read the sound in ${clip.name || 'that clip'}. Choose another, or No sound.`); }
  const source = mix.createBufferSource();
  source.buffer = buffer; source.connect(mix.destination);
  if (end === 'repeat') { source.loop = true; source.loopStart = from; source.loopEnd = Math.min(until, buffer.duration); }
  source.start(0, from);
  return mix.startRendering();
}

export async function sideBySide(clips: readonly GridClip[], { layout, fill, end, sound }: GridSettings, signal: AbortSignal, report: Progress) {
  signal.throwIfAborted();
  const opened: Opened[] = [];
  try {
    for (const clip of clips) opened.push(await open(clip, signal));
    const first = opened[0]!.video, plan = planGrid(clips.length, layout, first.videoWidth / first.videoHeight);
    const canvas = Object.assign(document.createElement('canvas'), { width: plan.width, height: plan.height }), g = canvas.getContext('2d');
    if (!g) throw Error('This browser cannot draw a video this large. Choose fewer clips.');
    const seconds = gridSeconds(opened.map(o => o.length), end), total = Math.round(seconds * FPS);
    const heard = sound === undefined ? null : await soundOf(clips[sound]!, opened[sound]!, seconds, end, signal);
    const blob = await writeMovie({
      canvas, seconds, fps: FPS, signal, sound: heard, preferOpus: true, requireFrameEncoding: true,
      async draw(_part, at) {
        // The middle of the output frame is never on the edge between two source frames.
        await Promise.all(opened.map(async o => {
          const t = o.from + gridMoment(at + .5 / FPS, o.length, end);
          if (o.times) {
            let index = o.times.findIndex(time => time > t) - 1;
            if (index < 0) index = o.times.length - 1;
            await showFrame(o.video, o.times, index, o.seconds, signal);
          } else {
            const to = Math.min(t, o.seconds - .001);
            if (Math.abs(o.video.currentTime - to) < 1e-4) return;
            const seek = mediaEvent(o.video, 'seeked', signal);
            o.video.currentTime = to;
            await seek;
          }
        }));
        signal.throwIfAborted();
        drawGrid(g, plan, opened.map((o, i) => ({ picture: o.video, name: clips[i]!.name })), fill);
        const n = Math.round(at * FPS) + 1;
        report(n / total, `Frame ${n} of ${total}`);
      },
    });
    return { blob, width: plan.width, height: plan.height, seconds };
  } finally { opened.forEach(close); }
}
