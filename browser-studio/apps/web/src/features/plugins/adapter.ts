import { strToU8, zipSync } from 'fflate';
import { fromCreation, LIMIT, picture, save, type Media } from '../../kit/media.ts';
import adobe from './adobe/index.ts';
import figma from './figma/index.ts';
import film from './film/index.ts';
import games from './games/index.ts';
import slack from './slack/index.ts';
import type { Files, Host, HostInput } from './types.ts';

const adapters = [...adobe, ...figma, ...film, ...games, ...slack];
export const findHost = (id: string) => adapters.find(host => host.id === id);

export interface Preview {
  original: Media;
  url: string;
  input: HostInput;
  files: Files;
  release(): void;
}

async function prepareStill(host: Host, media: Media, signal: AbortSignal) {
  const bitmap = await picture(media.blob);
  try {
    signal.throwIfAborted();
    const ratio = Math.min(1, (host.maxSide ?? Infinity) / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * ratio));
    const height = Math.max(1, Math.round(bitmap.height * ratio));
    if (width * height > 32_000_000) throw Error('Resize this picture to 32 megapixels or less and choose it again.');
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('This browser could not draw your picture. Try a smaller image.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
    const pixels = host.id === 'minecraft' || host.id === 'roblox' || host.preview
      ? ctx.getImageData(0, 0, width, height).data : undefined;
    if (pixels && host.preview) {
      const image = ctx.createImageData(width, height);
      image.data.set(host.preview(pixels));
      ctx.putImageData(image, 0, 0);
    }
    // Always encode the displayed frame. No extra frames, EXIF or source prompt travel with it.
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob || blob.size > LIMIT) throw Error('The PNG is too large. Choose a smaller picture.');
    return { blob, width, height, seconds: 5, pixels };
  } finally { bitmap.close(); }
}

async function prepareClip(host: Host, media: Media, signal: AbortSignal) {
  if (!host.video) throw Error(host.name + ' takes pictures here. Choose an image or a different plugin.');
  if (media.blob.type.split(';')[0] !== 'video/mp4') throw Error('Choose an MP4. For other formats, export an MP4 from the editing room first.');
  const { mediaEvent } = await import('@openhiggsfield/on-device');
  signal.throwIfAborted();
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  try {
    const loaded = mediaEvent(video, 'loadeddata', signal);
    video.src = media.url;
    await loaded;
    const { videoWidth: width, videoHeight: height, duration: seconds } = video;
    if (!width || !height || !Number.isFinite(seconds) || seconds <= 0) throw Error('Choose an MP4 that plays in this browser and has a known duration.');
    return { blob: media.blob, width, height, seconds, pixels: undefined };
  } finally { video.removeAttribute('src'); video.load(); }
}

/** Prepare one Library record. Authorization belongs to the mounted host session only. */
export async function prepare(host: Host, id: string, signal: AbortSignal): Promise<Preview> {
  const original = await fromCreation(id);
  if (!original) throw Error('This file is missing. Restore it from Library or choose another.');
  function release() { if (original) URL.revokeObjectURL(original.url); }
  try {
    signal.throwIfAborted();
    if (original.kind === 'audio') throw Error('Choose a picture or a supported clip.');
    const { blob, width, height, seconds, pixels } = original.kind === 'image'
      ? await prepareStill(host, original, signal) : await prepareClip(host, original, signal);
    signal.throwIfAborted();
    const input: HostInput = {
      title: 'Studio artwork', kind: original.kind, width, height, seconds, pixels,
      bytes: new Uint8Array(await blob.arrayBuffer()), filename: original.kind === 'image' ? 'artwork.png' : 'artwork.mp4',
    };
    signal.throwIfAborted();
    const files = await host.build(input);
    signal.throwIfAborted();
    const url = blob === original.blob ? original.url : URL.createObjectURL(blob);
    return { original, input, files, url, release() {
      release();
      if (url !== original.url) URL.revokeObjectURL(url);
    } };
  } catch (error) { release(); throw error; }
}

export function downloadKit(host: Host, preview?: Preview) {
  const content = preview ? preview.files : host.setup;
  if (!content) throw Error('Choose a picture to make your download.');
  const files: Record<string, Uint8Array> = {};
  for (const [path, value] of Object.entries(content)) files[path] = typeof value === 'string' ? strToU8(value) : value;
  if (preview) files[preview.input.filename] = preview.input.bytes;
  files['Studio guide.txt'] = strToU8([host.name, host.summary, ...host.steps, 'Undo', host.undo].join('\n\n'));
  const archive = zipSync(files, { level: 0 });
  save(new Blob([archive], { type: 'application/zip' }), 'studio-' + host.id + (preview ? '-artwork' : '-setup') + '.zip');
}
