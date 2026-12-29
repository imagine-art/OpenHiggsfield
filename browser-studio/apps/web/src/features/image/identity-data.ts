import { zipSync } from 'fflate';
import { picture } from '../../kit/media.ts';

export function checkPortrait(width: number, height: number, pixels: Uint8ClampedArray, known: Set<string>) {
  if (Math.min(width, height) < 512) throw Error('Choose a photo at least 512 pixels on each side.');
  let light = 0, dark = 255, key = '';
  for (let i = 0; i < pixels.length; i += 4) {
    const value = Math.round((pixels[i]! + pixels[i + 1]! * 2 + pixels[i + 2]!) / 4);
    light = Math.max(light, value); dark = Math.min(dark, value);
    key += String.fromCharCode(value);
  }
  if (light - dark < 20) throw Error('Choose a clear, well-lit portrait with more contrast.');
  if (known.has(key)) throw Error('This photo is repeated. Choose a different angle.');
  known.add(key);
}

/** Decode one picture at a time. Re-encode to remove location, file names and
 * other metadata before sending portraits anywhere. Preview the actual center crop. */
export async function preparePortraits(files: File[], signal: AbortSignal, report: (note: string) => void) {
  if (files.length < 10 || files.length > 30) throw Error('Choose 10 to 30 different portraits.');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('This browser cannot prepare the portraits.');
  const prepared: File[] = [], known = new Set<string>();
  for (const [index, file] of files.entries()) {
    signal.throwIfAborted();
    report('Checking photo ' + (index + 1) + ' of ' + files.length);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20e6)
      throw Error('Choose JPEG, WebP or PNG pictures under 20 MB each.');
    const photo = await picture(file);
    try {
      const side = Math.min(photo.width, photo.height);
      const draw = (size: number) => {
        canvas.width = canvas.height = size;
        ctx.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, size, size);
      };
      draw(32);
      checkPortrait(photo.width, photo.height, ctx.getImageData(0, 0, 32, 32).data, known);
      draw(Math.min(side, 1024));
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(result => result ? resolve(result) : reject(Error('Could not prepare the picture.')), 'image/jpeg', 0.95));
      prepared.push(new File([blob], 'portrait-' + index + '.jpg', { type: blob.type }));
    } catch (error) {
      throw Error(file.name + ' · ' + (error as Error).message);
    } finally { photo.close(); }
  }
  signal.throwIfAborted();
  return prepared;
}

export async function portraitArchive(files: File[]) {
  const entries = await Promise.all(files.map(async f => [f.name, new Uint8Array(await f.arrayBuffer())] as const));
  const bytes = zipSync(Object.fromEntries(entries), { level: 0 });
  return new Blob([new Uint8Array(bytes)], { type: 'application/zip' });
}
