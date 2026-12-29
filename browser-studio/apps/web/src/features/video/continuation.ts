import type { ModelSpec } from '@openhiggsfield/contracts';
import { addClip, edits, keep, newEdit, type Edit } from '@openhiggsfield/studio-core';
import { lengthOfMedia } from '../../kit/duration.ts';
import type { Media } from '../../kit/media.ts';

export function acceptsStill(m: ModelSpec) {
  return m.output === 'video' && !m.slots.video?.required && !m.slots.audio?.required &&
    !!(m.slots.start || m.slots.references) && m.id !== 'effects';
}

export function samplePosition(duration: number, offset: number) {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(offset) || offset < 0) {
    throw Error('Choose a clip with a readable length.');
  }
  return Math.max(0, duration - Math.max(.001, offset));
}

export function frameSize(width: number, height: number) {
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) throw Error('The recording needs a visible picture.');
  const scale = Math.min(1, 1600 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Seek locally. Do not share the source clip when asking a model for a continuation. */
export async function ending(blob: Blob, offset: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const duration = await lengthOfMedia(blob, 'video');
  signal.throwIfAborted();
  const seconds = samplePosition(duration, offset);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const abort = () => finish(Error('Reading stopped.'));
      const fail = () => finish(Error('The last picture could not be read. Try a different MP4 or move back a frame.'));
      const timer = setTimeout(fail, 15000);
      function finish(error?: Error) {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        video.onseeked = video.onloadedmetadata = video.onloadeddata = video.onerror = null;
        if (error) reject(error); else resolve();
      }
      signal.addEventListener('abort', abort);
      video.onerror = fail;
      video.onloadedmetadata = () => { if (seconds) video.currentTime = seconds; };
      video.onloadeddata = () => { if (!seconds) finish(); };
      video.onseeked = () => { if (video.readyState >= 2) finish(); else video.onloadeddata = () => finish(); };
      video.src = url;
    });
    signal.throwIfAborted();
    const canvas = Object.assign(document.createElement('canvas'), frameSize(video.videoWidth, video.videoHeight));
    const g = canvas.getContext('2d');
    if (!g) throw Error('A canvas is required to capture the last picture.');
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', .94));
    if (!image?.size || image.size > 4 * 1024 * 1024) throw Error('Choose a smaller clip to capture a reference under 4 MB.');
    signal.throwIfAborted();
    return { image, seconds, duration, width: canvas.width, height: canvas.height };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

type Source = { assetId: string; full: number; name: string };

export function buildJoin(a: Source, b: Source, trim: number, aspect: string) {
  if (![a.full, b.full, trim].every(Number.isFinite) || a.full - trim < .2 || b.full < .2 || trim < 0) {
    throw Error('Use clips at least 0.2 seconds long and leave enough of the first clip.');
  }
  const edit: Edit = { ...newEdit('Extended shot'), aspect };
  const first = addClip(edit, { ...a, kind: 'video', length: a.full - trim });
  return addClip(first, { ...b, kind: 'video', length: b.full });
}

export async function joinClips(source: Media, tail: Media, trim: number, aspect: string) {
  const lengths = await Promise.all([lengthOfMedia(source.blob,'video'), lengthOfMedia(tail.blob,'video')]);
  const project = buildJoin({ assetId: source.assetId ?? '', full:lengths[0], name: source.name },
    { assetId:tail.assetId ?? '', full:lengths[1], name: tail.name }, trim, aspect);
  await edits.load();
  for (const [i, media] of [source, tail].entries()) {
    if (!project.clips[i]!.assetId) project.clips[i]!.assetId = await keep(media.blob, media.name);
  }
  await edits.save(project);
  return project.id;
}
