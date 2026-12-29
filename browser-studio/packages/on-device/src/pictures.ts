import { clearModels as clear, downloadNote, runJob } from './vendor/massless/image-ai.js';
import { fitWithin, modnetSize, resizeChannel, upscaleCheck, WORK_MAX } from './vendor/massless/image-tools.js';
import type { Progress } from './stage.ts';
import { subjectMask } from './subject.ts';

export type LocalModel = 'depth' | 'modnet' | 'birefnet' | 'esrgan';
/** What the first use of a model will download, in words, before anything is downloaded. */
export const firstUse = async (model: LocalModel) => downloadNote(model);
export const clearModels = clear;

async function pixels(blob: Blob, max = WORK_MAX) {
  const image = await createImageBitmap(blob); const size = fitWithin(image.width, image.height, max);
  const canvas = document.createElement('canvas'); canvas.width = size.w; canvas.height = size.h;
  const context = canvas.getContext('2d', { willReadFrequently: true })!; context.imageSmoothingQuality = 'high'; context.drawImage(image, 0, 0, size.w, size.h); image.close();
  return { canvas, context, w: size.w, h: size.h };
}
const png = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('This browser could not save the picture.'))), 'image/png'));
const options = (transfer: Transferable[], onProgress?: Progress, signal?: AbortSignal) => ({ transfer, signal, ...(onProgress ? { onProgress } : {}) });

/** Removes the background. `fine` uses a bigger, slower model that is better with hair and thin edges. */
export async function cutOut(blob: Blob, { fine = false, quick = false, onProgress, signal }: { fine?: boolean; quick?: boolean; onProgress?: Progress; signal?:AbortSignal } = {}): Promise<Blob> {
  const { canvas, context, w, h } = await pixels(blob);
  const size = quick ? { w:320,h:320 } : fine ? { w: 512, h: 512 } : modnetSize(w, h);
  if (Math.max(size.w, size.h) > 4096) throw Error('Crop this narrow picture or use the detail model.');
  const small = document.createElement('canvas'); small.width = size.w; small.height = size.h;
  const input = small.getContext('2d', { willReadFrequently: true })!; input.drawImage(canvas, 0, 0, size.w, size.h);
  const { data } = input.getImageData(0, 0, size.w, size.h);
  const matte = quick ? await subjectMask(data,onProgress,signal) :
    (await runJob<{ matte: Uint8Array }>('remove-bg', { model: fine ? 'birefnet' : 'modnet', rgba: data, w: size.w, h: size.h }, options([data.buffer], onProgress, signal))).matte;
  const full = resizeChannel(matte, size.w, size.h, w, h); const picture = context.getImageData(0, 0, w, h);
  for (let i = 0; i < full.length; i++) picture.data[i * 4 + 3] = (picture.data[i * 4 + 3]! * full[i]!) / 255;
  context.putImageData(picture, 0, 0); return png(canvas);
}
/** Empty when the picture can be enlarged that much, otherwise the reason in plain words. */
export const enlargeLimit = (w: number, h: number, factor: 2 | 4) => { const check = upscaleCheck(w, h, factor); return check.ok ? '' : check.message ?? 'This picture is too big.'; };
export async function enlarge(blob: Blob, factor: 2 | 4, onProgress?: Progress, signal?: AbortSignal): Promise<Blob> {
  const { context, w, h } = await pixels(blob); const reason = enlargeLimit(w, h, factor); if (reason) throw new Error(reason);
  return fromPixels(await enlargeFrame(context.getImageData(0, 0, w, h), factor, onProgress, signal));
}
export async function enlargeFrame({ data, width: w, height: h }: ImageData, factor: 2 | 4, onProgress?: Progress, signal?: AbortSignal) {
  const result = await runJob<{ data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number }>('upscale', { rgba: data, w, h, factor }, options([data.buffer], onProgress, signal));
  if (result.w !== w * factor || result.h !== h * factor || result.data.length !== result.w * result.h * 4)
    throw Error('The model returned an incomplete frame. Retry with a smaller source.');
  return result;
}
/** Fills the painted area with what is around it. `mask` is a canvas where anything not transparent is painted. */
export async function eraseArea(blob: Blob, mask: HTMLCanvasElement, onProgress?: Progress, method: 'detail' | 'texture' = 'detail', signal?: AbortSignal): Promise<Blob> {
  const { context, w, h } = await pixels(blob, 2048); const painted = document.createElement('canvas'); painted.width = w; painted.height = h;
  const c = painted.getContext('2d', { willReadFrequently: true })!; c.drawImage(mask, 0, 0, w, h);
  const strokes = c.getImageData(0, 0, w, h).data; const hole = Uint8Array.from({ length: w * h }, (_, i) => (strokes[i * 4 + 3]! > 20 ? 1 : 0));
  const { data } = context.getImageData(0, 0, w, h);
  return fromPixels(await runJob<{ data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number }>('erase', { rgba: data, w, h, hole, method }, options([data.buffer], onProgress, signal)));
}
function fromPixels({ data, w, h }: { data: Uint8ClampedArray<ArrayBuffer>; w: number; h: number }) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0); return png(canvas);
}
