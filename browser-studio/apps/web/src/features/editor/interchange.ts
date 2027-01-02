import { asset, interchange, type Clip, type Edit, type InterchangeMedia } from '@openhiggsfield/studio-core';
import { ratioOf } from '../../kit/local.ts';
import { videoSize } from '../../kit/media-shape.ts';
import { ending, fileName, picture, save } from '../../kit/media.ts';

/** The zip written here has no 64-bit sizes. */
const LIMIT = 0xffff_0000;

/** An editor shows an empty, offline track if the file promises sound it does not have. */
async function hasSound(blob: Blob) {
  const { movieSource, audioForMix } = await import('@openhiggsfield/on-device');
  const known = (await movieSource(blob))?.hasAudio;
  if (known !== undefined) return known;
  try {
    const input = await audioForMix(blob);
    if (!input) return false;
    await new OfflineAudioContext(2, 1, 48_000).decodeAudioData(input.bytes);
    return true;
  } catch { return blob.size > 100 * 1024 * 1024; }
}

async function inspect(clip: Clip, blob: Blob): Promise<Omit<InterchangeMedia, 'path'>> {
  try {
    if (clip.kind === 'audio') return { width: 0, height: 0, hasAudio: true };
    if (clip.kind === 'image') {
      const bitmap = await picture(blob);
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return { ...size, hasAudio: false };
    }
    return { ...await videoSize(blob), hasAudio: await hasSound(blob) };
  } catch { throw Error(`Could not read ${clip.name}. Replace it and export again.`); }
}

const safe = (name: string) => name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'clip';

/** Editors read JPEG and PNG stills everywhere, but often not the studio's WebP and AVIF. */
async function portableStill(blob: Blob, name: string) {
  if (/^image\/(jpeg|png)$/.test(blob.type)) return blob;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await picture(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    return await canvas.convertToBlob({ type: 'image/png' });
  } catch { throw Error(`Could not read ${name}. Replace it and export again.`); }
  finally { bitmap?.close(); }
}

/** Writes the timeline and every original it uses into one zip for another editor. */
export async function exportForEditors(edit: Edit) {
  const media = new Map<string, InterchangeMedia>();
  const files: [string, Blob][] = [];
  let total = 0;
  for (const clip of [...edit.clips, ...edit.sounds]) {
    if (media.has(clip.assetId)) continue;
    const original = await asset(clip.assetId);
    if (!original) throw Error(`The original file of ${clip.name} is missing. Add it again.`);
    const blob = clip.kind === 'image' ? await portableStill(original, clip.name) : original;
    total += blob.size;
    if (total > LIMIT) throw Error('These originals are larger than 4 GB together. Split the edit and export each part.');
    const extension = ending(blob.type) === 'bin' ? /\.([a-z0-9]{2,5})$/i.exec(clip.name)?.[1]?.toLowerCase() ?? 'bin' : ending(blob.type);
    const path = `media/${String(files.length + 1).padStart(2, '0')}-${safe(clip.name)}.${extension}`;
    media.set(clip.assetId, { path, ...await inspect(clip, blob) });
    files.push([path, blob]);
  }
  const ratio = ratioOf(edit.aspect);
  const width = ratio >= 1 ? 1920 : Math.round(1920 * ratio / 2) * 2;
  const result = interchange(edit, media, { width, height: Math.round(width / ratio / 2) * 2 });
  if (files.some(([, blob]) => /webm|matroska/.test(blob.type)))
    result.notes.push('Some media is WebM, which Premiere Pro cannot read. DaVinci Resolve may need it converted too.');
  const readme = [
    `${edit.name}`, '',
    'timeline.otio  OpenTimelineIO: DaVinci Resolve, Kdenlive and other tools that read OTIO.',
    'timeline.xml   Final Cut Pro 7 XML: Adobe Premiere Pro and DaVinci Resolve.',
    'media/         The original files. Unzip everything first. If your editor asks, point it to this folder.',
    'Timelines are 30 frames per second.',
    ...(result.notes.length ? ['', 'Check these after import:', ...result.notes.map(note => '- ' + note)] : []), '',
  ].join('\n');
  const text: [string, string | undefined][] = [['timeline.otio', result.otio], ['timeline.xml', result.xml], ['captions.srt', result.captions], ['titles.srt', result.titles], ['README.txt', readme]];
  for (const [name, content] of text) if (content) files.push([name, new Blob([content])]);
  save(await zip(files), fileName(edit.name + ' for editors', 'application/zip').replace(/\.bin$/, '.zip'));
  return result.notes;
}

/** Stored, not compressed: video and pictures already are. Chunks become Blobs so the browser may page them out. */
async function zip(files: [string, Blob][]) {
  const { Zip, ZipPassThrough } = await import('fflate');
  const parts: Blob[] = [];
  let failure: Error | undefined;
  const archive = new Zip((error, chunk) => { if (error) failure = error; else parts.push(new Blob([chunk as BlobPart])); });
  for (const [name, blob] of files) {
    const entry = new ZipPassThrough(name);
    archive.add(entry);
    const reader = blob.stream().getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      entry.push(value);
    }
    entry.push(new Uint8Array(0), true);
    if (failure) throw failure;
  }
  archive.end();
  if (failure) throw failure;
  return new Blob(parts, { type: 'application/zip' });
}
