/** Work that this browser does by itself. Loaded only when a page needs it. */
import type { Finish } from './finish.ts';
export type Tell = (fraction: number, words: string) => void;
export interface ClipOptions { move: string; seconds: number; strength?: number; aspect?: string; finish?: string; long?: number; quickDepth?: boolean }
export const ratioOf = (aspect: string, fallback = 16 / 9) => { const [w, h] = aspect.split(':').map(Number); return w && h ? w / h : fallback; };
/** Turns a photo into a video with a moving camera. Nothing is uploaded. */
export async function cameraClip(photo: Blob, { move, seconds, strength = 1, aspect, finish = 'clean', long = 1280, quickDepth = false }: ClipOptions, tell?: Tell, signal?: AbortSignal): Promise<Blob> {
  signal?.throwIfAborted();
  const { PhotoStage, guessDepth, measureDepth, FINISHES, writeMovie, movieSize } = await import('@openhiggsfield/on-device');
  signal?.throwIfAborted();
  const image = await createImageBitmap(photo);
  let stage: InstanceType<typeof PhotoStage> | undefined;
  try {
    signal?.throwIfAborted();
    const size = movieSize(aspect ? ratioOf(aspect) : image.width / image.height, long);
    const canvas = Object.assign(document.createElement('canvas'), size);
    const renderer = stage = new PhotoStage(canvas);
    const depth = quickDepth ? guessDepth(image) : await measureDepth(image,
      (fraction, words) => tell?.(fraction * .4, words), signal).catch(() => {
        signal?.throwIfAborted();
        throw Error('Depth measurement failed. Check the model download and retry, or use Quick depth in Camera Moves.');
      });
    signal?.throwIfAborted();
    renderer.load(image, depth);
    renderer.resize(size.width, size.height);
    const fx: Finish | undefined = FINISHES.find(f => f.id === finish)?.fx;
    const start = quickDepth ? 0 : .4;
    return await writeMovie({ canvas, seconds, signal,
      draw: t => renderer.drawMove(move, t, { strength, ...(fx ? { finish: fx } : {}), time: t * seconds }),
      onProgress: fraction => tell?.(start + fraction * (1 - start), 'Writing the video'),
    });
  } finally {
    stage?.dispose();
    image.close();
  }
}
