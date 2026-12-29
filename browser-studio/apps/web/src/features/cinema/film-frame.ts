import { picture } from '../../kit/media.ts';

export const shapes = ['21:9', '16:9', '3:2', '4:3', '1:1', '3:4', '2:3', '9:16'] as const;
export type Frame = { shape: typeof shapes[number]; grade: number; position: number };

/** Keep the requested ratio exact, including on models that only produce 16:9. */
export function cropFrame(w: number, h: number, frame: Frame, limit: number) {
  const [x = 1, y = 1] = frame.shape.split(':').map(Number);
  const scale = Math.min(w / x, h / y);
  const unit = Math.max(1, Math.floor(Math.min(scale, limit / Math.max(x, y))));
  const width = scale * x, height = scale * y;
  const crop = { x: (w - width) * frame.position / 100, y: (h - height) * frame.position / 100, width, height };
  return { width: x * unit, height: y * unit, crop };
}

export async function develop(input: Blob, frame: Frame, limit = 4096) {
  const { default: Konva } = await import('konva');
  const image = await picture(input);
  const { width, height, crop } = cropFrame(image.width, image.height, frame, limit);
  const still = new Konva.Image({ image, width, height, crop, listening: false });
  try {
    if (frame.grade) {
      still.cache({ pixelRatio: 1 });
      still.filters([Konva.Filters.HSL, Konva.Filters.Contrast]);
      still.saturation(-frame.grade / 240);
      still.contrast(frame.grade * .14);
    }
    return await still.toBlob({ width, height, pixelRatio: 1, mimeType: 'image/png' });
  } finally {
    still.destroy();
    image.close();
  }
}
