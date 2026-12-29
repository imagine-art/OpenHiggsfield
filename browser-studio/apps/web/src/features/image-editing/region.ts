import type { Mark } from '@openhiggsfield/studio-core';
import { picture } from '../../kit/media.ts';
import { paint, png, surface } from '../../kit/paint.ts';
import { previewImageEdit } from '../../kit/studio.ts';

export type Mode = 'adjust' | 'erase' | 'repair' | 'prompt';
export interface Changes { brightness: number; contrast: number; saturation: number }
export const initial: Changes = { brightness: 100, contrast: 100, saturation: 100 };

/** Work in source pixels. The alpha mask also clips model outputs and local texture fills. */
export function adjust(pixels: Uint8ClampedArray, values: Changes, mask?: Uint8ClampedArray) {
  if (mask && mask.length !== pixels.length) throw Error('The selection does not fit this image.');
  const sat = values.saturation / 100;
  for (let i = 0; i < pixels.length; i += 4) {
    const opacity = mask ? mask[i + 3]! / 255 : 1;
    if (!opacity) continue;
    const gray = pixels[i]! * .2126 + pixels[i + 1]! * .7152 + pixels[i + 2]! * .0722;
    for (let channel = i; channel < i + 3; channel++) {
      const tone = gray + sat * (pixels[channel]! - gray);
      const result = Math.max(0, Math.min(255, (tone * values.brightness / 100 - 128) * values.contrast / 100 + 128));
      pixels[channel] = pixels[channel]! * (1 - opacity) + result * opacity;
    }
  }
}

export function validateDimensions(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0 ||
      width * height > 24_000_000 || Math.max(width,height) > 16384) {
    throw Error('Choose a picture of 24 megapixels or less, with each side at most 16,384 pixels.');
  }
}

/** The white area in this full-size guide is exactly the editable selection. */
export async function maskFile(width: number, height: number, marks: Mark[]) {
  validateDimensions(width, height);
  const mask = surface(width, height);
  paint(mask, marks, true);
  validateArea(mask.getImageData(0, 0, width, height).data, false);
  mask.globalCompositeOperation = 'destination-over';
  mask.fillStyle = '#000';
  mask.fillRect(0, 0, width, height);
  return png(mask.canvas);
}
export function validateArea(alpha: Uint8ClampedArray, erase: boolean) {
  let selected = 0;
  for (let i = 3; i < alpha.length; i += 4) if (alpha[i]! > 20) selected++;
  if (!selected) throw new Error('Select an area with the brush or box.');
  if (erase && selected === alpha.length / 4) throw new Error('Leave some surrounding texture to fill the selection.');
}

// Center both layers in the same square. Unpad the result with this exact
// rectangle so even a very wide input keeps its original selection coordinates.
export function fitSelection(width: number, height: number) {
  const scale = 512 / Math.max(width,height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { x:Math.floor((512 - w) / 2), y:Math.floor((512 - h) / 2), w, h };
}

export async function revision(source: ImageBitmap, marks: Mark[], mode: Mode, changes: Changes, prompt: string,
  signal: AbortSignal, status: (s: string) => void, strength?: number,
  connected?: (source:Blob,mask:Blob)=>Promise<Blob>) {
  const { width, height } = source;
  signal.throwIfAborted();
  validateDimensions(width, height);
  const mask = surface(width, height);
  paint(mask, marks, true);
  const selection = mask.getImageData(0, 0, width, height).data;
  validateArea(selection, mode === 'erase' || mode === 'repair');
  const original = surface(width, height);
  original.drawImage(source, 0, 0);
  if (mode === 'adjust') {
    // Compositing the adjusted source over itself would increase its opacity.
    const frame = original.getImageData(0, 0, width, height);
    adjust(frame.data, changes, selection);
    original.putImageData(frame, 0, 0);
    return png(original.canvas);
  }
  const patch = surface(width, height);
  if (mode === 'prompt' && strength !== undefined) {
    const {x,y,w,h} = fitSelection(width,height);
    const pad = (canvas: HTMLCanvasElement) => {
      const result = surface(512,512);
      result.fillStyle = '#000';
      result.fillRect(0,0,512,512);
      result.imageSmoothingQuality = 'high';
      result.drawImage(canvas,x,y,w,h);
      return result;
    };
    const guide = pad(mask.canvas);
    const gray = guide.getImageData(0,0,512,512).data;
    if (!gray.some((value,i)=>i%4===0 && value>20)) throw Error('Draw a larger selection for this model.');
    const [image,modelMask] = await Promise.all([png(pad(original.canvas).canvas), png(guide.canvas)]);
    signal.throwIfAborted();
    const result = await previewImageEdit(image, modelMask, prompt, signal, status, strength);
    signal.throwIfAborted();
    const photo = await picture(result);
    try {
      if(photo.width !== 512 || photo.height !== 512) throw Error('The edited picture has the wrong size. Check your model and try again.');
      patch.drawImage(photo,x,y,w,h,0,0,width,height);
    } finally { photo.close(); }
  } else {
    const input = await png(original.canvas);
    let result: Blob;
    if (mode === 'erase' || mode === 'repair') {
      const { eraseArea } = await import('@openhiggsfield/on-device');
      result = await eraseArea(input, mask.canvas, (_, label) => status(label), mode === 'erase' ? 'texture' : 'detail', signal);
    } else {
      const guide = surface(width, height);
      guide.fillStyle = '#000';
      guide.fillRect(0, 0, width, height);
      guide.drawImage(mask.canvas, 0, 0);
      const file = await png(guide.canvas);
      signal.throwIfAborted();
      result = connected ? await connected(input,file) : await previewImageEdit(input, file, prompt, signal, status);
    }
    signal.throwIfAborted();
    const photo = await picture(result);
    try { patch.drawImage(photo, 0, 0, width, height); } finally { photo.close(); }
  }
  patch.globalCompositeOperation = 'destination-in';
  patch.drawImage(mask.canvas, 0, 0);
  original.drawImage(patch.canvas, 0, 0);
  return png(original.canvas);
}
