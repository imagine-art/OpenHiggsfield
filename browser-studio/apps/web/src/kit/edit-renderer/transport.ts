import type { MovieFormat } from '@openhiggsfield/on-device';
import { addCreation, asset, lengthOf, sourceIds, type Edit } from '@openhiggsfield/studio-core';
import { ratioOf } from '../local.ts';
import { fileName, save } from '../media.ts';
import { drawFrame, mixSound, Pictures } from './film.ts';

interface Playback {
  edit: Edit;
  canvas: HTMLCanvasElement;
  pictures: Pictures;
  from: number;
  original?: boolean;
  tick: (t: number) => void;
  end: (error?: string) => void;
}

/** Sound-linked edits use one decoded mix and its hardware clock. Seeking starts a fresh source at the playhead. */
export function playTimeline({ edit, canvas, pictures, from, original, tick, end }: Playback) {
  const total = lengthOf(edit);
  const offset = from >= total - 0.001 ? 0 : from;
  const linked = edit.sounds.some(c => (c.follow || c.lower) && c.volume > 0 && c.length > 0);
  const leaving = new AbortController();
  let alive = true;
  let frame = 0;
  let context: AudioContext | undefined;
  let sound: AudioBufferSourceNode | undefined;

  async function start() {
    let clock = () => performance.now() / 1000;
    if (linked) {
      context = new AudioContext();
      await context.resume();
      if (!alive) return;
      const [buffer] = await Promise.all([
        mixSound({ ...edit, clips: [], layers: [] }, total, false, leaving.signal, edit),
        ...edit.clips.filter(c => c.kind === 'image').map(c => pictures.image(c))
      ]);
      if (!alive) return;
      if (!buffer) throw new Error('The linked sounds could not be mixed.');
      sound = context.createBufferSource();
      sound.buffer = buffer;
      sound.connect(context.destination);
      clock = () => context!.currentTime;
    }
    const began = clock();
    sound?.start(began, offset);
    const fail = (message: string) => {
      if (!alive) return;
      alive = false;
      end(message);
    };
    const loop = () => {
      if (!alive) return;
      const at = offset + (clock() - began);
      if (at >= total) { tick(0); end(); return; }
      tick(at);
      pictures.play(edit, at, linked, fail);
      void drawFrame(canvas, edit, at, pictures, false, original)
        .catch(() => fail('The preview could not be drawn. Check your source files and retry.'));
      frame = requestAnimationFrame(loop);
    };
    loop();
  }
  void start().catch(e => { if (alive) end((e as Error).message); });
  return () => {
    alive = false;
    leaving.abort();
    cancelAnimationFrame(frame);
    sound?.stop();
    sound?.disconnect();
    if (context && context.state !== 'closed') void context.close();
    void pictures.pauseAll();
  };
}

/** The exported frame size. */
export function movieShape(aspect: Edit['aspect']) {
  const ratio = ratioOf(aspect);
  const width = ratio >= 1 ? 1920 : Math.round(1920 * ratio / 2) * 2;
  return { width, height: Math.round(width / ratio / 2) * 2 };
}

/** Splitting one source into shots does not change its presentation clock. */
export function uninterruptedSource(edit: Edit) {
  const first = edit.clips[0];
  if (!first || first.kind !== 'video') return;
  if (edit.clips.some(c => c.assetId !== first.assetId || c.transition || Math.abs(c.start - c.from) > .001)) return;
  const last = edit.clips.at(-1)!;
  if (Math.abs(last.start + last.length - first.full) > .002) return;
  return first.assetId;
}

export async function exportTimeline(edit: Edit, signal: AbortSignal, progress: (fraction: number) => void, retain?: (draft: Edit) => Promise<Edit>, transfer?: (master: Blob) => void, format?: MovieFormat) {
  if (edit.room) throw Error('Open this project in Editing Room to export all tracks.');
  const total = lengthOf(edit);
  const canvas = Object.assign(document.createElement('canvas'), movieShape(edit.aspect));
  const own = new Pictures();
  own.exporting = true;
  try {
    const { writeMovie, movieSource, matchLoudness, channelsOf } = await import('@openhiggsfield/on-device');
    const id = uninterruptedSource(edit);
    const original = id && (edit.moments?.length || total >= 30) ? await asset(id) : undefined;
    const clock = original ? await movieSource(original, signal) : undefined;
    const source = clock && Math.abs(clock.duration - total) < .05 &&
      clock.times.every((t, i) => t < clock.duration && (!i || t > clock.times[i - 1]!)) ? clock : undefined;
    // A chosen loudness changes the samples, so the original audio packets cannot be copied.
    const extra = !!edit.sounds.length || !!edit.layers?.some(l => l.kind === 'video' && l.volume > 0);
    const originalAudio = edit.loudness === undefined && !extra && edit.clips.every(c => c.volume === 1) ? source?.audio : undefined;
    const sound = originalAudio || (!extra && source?.hasAudio === false) ? null : await mixSound(edit, total, false, signal);
    if (signal.aborted) return;
    if (sound && edit.loudness !== undefined) await matchLoudness(channelsOf(sound), sound.sampleRate, edit.loudness, signal);
    const blob = await writeMovie({ canvas, seconds: source?.duration ?? total,
      ...(source && { fps: source.times.length / source.duration, frameTimes: source.times }),
      // WebM holds no AAC, so mix the sound again instead of copying it.
      ...(format === 'webm' ? {} : { originalAudio }), ...(format && { format }),
      requireFrameEncoding: !!edit.moments?.length || total >= 30,
      draw: (_, s) => drawFrame(canvas, edit, Math.min(s + (source ? .0001 : 0), total - 0.001), own, true),
      // Opus carries its encoder delay in the MP4. Browsers without support
      // still use the existing AAC or real-time recording fallback.
      sound: format === 'webm' && originalAudio ? await mixSound(edit, total, false, signal) : sound, preferOpus: true, onProgress: progress, signal });
    if (signal.aborted) return;
    if (transfer) { transfer(blob); return; }
    const timeline = retain ? await retain(edit) : edit;
    if (signal.aborted) return;
    await addCreation(blob, {
      kind: 'video', prompt: edit.name, from: 'editor', modelName: 'Editing Room', editId: timeline.id,
      aspect: edit.aspect, duration: String(Math.round(total * 1000) / 1000),
      sourceIds: sourceIds(...[...timeline.clips, ...timeline.sounds, ...timeline.layers ?? []].map(clip => clip.assetId),
        ...(timeline.moments ?? []).map(m => m.render?.assetId)),
    });
    save(blob, fileName(edit.name, blob.type));
  } finally { own.dispose(); }
}
