import type { Project } from '@openhiggsfield/contracts';
import { addCreation, asset, lengthOf, positionAt, previewAsset, saveAnimatic, sourceIds } from '@openhiggsfield/studio-core';
import { movieSize, writeMovie } from '@openhiggsfield/on-device';
import { lengthOfMedia } from '../../kit/duration.ts';
import { drawFrame, mixSound, Pictures } from '../../kit/edit-renderer/film.ts';
import { ratioOf } from '../../kit/local.ts';
import { fileName, save } from '../../kit/media.ts';
import { cameraPose, filmTimeline } from './playback.ts';

async function encode(project: Project, signal: AbortSignal, onProgress: (fraction: number) => void) {
  const edit = filmTimeline(project);
  const seconds = lengthOf(edit);
  const lengths = edit.clips.map(clip => clip.length);
  const { width, height } = movieSize(ratioOf(project.aspect), 1280);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  if (!context) throw Error('Could not open a drawing surface. Close other tabs and try again.');
  const pictures = new Pictures();
  pictures.exporting = true;
  try {
    const sound = await mixSound(edit, seconds, false, signal);
    signal.throwIfAborted();
    const output = await writeMovie({ canvas, seconds, signal, onProgress, sound, preferOpus: true,
      async draw(_, at) {
        const t = Math.min(at, seconds - .001);
        const position = positionAt(lengths, t);
        if (!position) throw Error('A shot has no duration. Check the film lengths and retry.');
        const shot = project.shots[position.index]!;
        context.fillStyle = '#000';
        context.fillRect(0, 0, width, height);
        context.save();
        try {
          if (!shot.videoId && shot.move !== 'static') {
            const { zoom, x, y, angle } = cameraPose(shot, position.progress);
            context.translate(width / 2, height / 2);
            context.scale(zoom, zoom);
            context.translate(width * x / 100, height * y / 100);
            context.rotate(angle * Math.PI / 180);
            context.translate(-width / 2, -height / 2);
          }
          await drawFrame(canvas, edit, t, pictures, true);
        } finally { context.restore(); }
      },
    });
    signal.throwIfAborted();
    if (!output.size) throw Error('No frames were written. Try exporting again in Chrome.');
    return { output, edit, seconds };
  } finally { pictures.dispose(); }
}

export async function saveMovie(project: Project, signal: AbortSignal, onProgress: (fraction: number) => void) {
  const { output, edit, seconds } = await encode(project, signal, onProgress);
  await addCreation(output, { kind: 'video', aspect: project.aspect, duration: String(seconds),
    prompt: project.title, modelName: 'Cinema export', from: 'cinema',
    sourceIds: sourceIds(...edit.clips.map(clip => clip.assetId)) });
  save(output, fileName(project.title || 'film', output.type));
}

/** Keep individual cuts and original sources wherever the timeline supports them.
 * Moving pictures and final-frame holds need Cinema's renderer. Promote their
 * temporary clips together in the same transaction as the new timeline. */
export async function saveFilmEdit(project: Project, signal: AbortSignal, progress: (fraction: number) => void) {
  const edit = filmTimeline(project);
  const sources = new Map<string, number>();
  const temporary: ReturnType<typeof previewAsset>[] = [];
  const seconds = lengthOf(edit);
  try {
    for (const [i, clip] of edit.clips.entries()) {
      signal.throwIfAborted();
      const shot = project.shots[i]!;
      const file = await asset(clip.assetId);
      if (!file) throw Error('Restore the source file for shot ' + (i + 1) + ' and try again.');
      if (clip.kind === 'video') {
        clip.full = sources.get(clip.assetId) ?? await lengthOfMedia(file, 'video');
        sources.set(clip.assetId, clip.full);
      }
      if (clip.kind === 'video' ? clip.full + .001 < clip.length : shot.move !== 'static') {
        signal.throwIfAborted();
        const { output } = await encode({ ...project, shots: [shot] }, signal,
          fraction => progress((clip.start + fraction * clip.length) / seconds));
        const source = previewAsset(output);
        temporary.push(source);
        // The rendered clip already includes the shot volume.
        edit.clips[i] = { ...clip, assetId: source.id, kind: 'video', full: clip.length, volume: 1 };
      }
      progress((clip.start + clip.length) / seconds);
    }
    signal.throwIfAborted();
    return await saveAnimatic(edit);
  } finally { temporary.forEach(source => source.release()); }
}
