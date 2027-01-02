import { layerBox, layerOpacity, layersAt, type Edit } from '@openhiggsfield/studio-core';
import type { Pictures } from './film.ts';

/** Draws the layers over the finished picture, lowest first. `seek` is passed in when a frame must match exactly. */
export async function paintLayers(g: CanvasRenderingContext2D, e: Edit, t: number, pictures: Pictures, frame: number, seek?: (v: HTMLVideoElement, t: number) => Promise<boolean>) {
  const { width: W, height: H } = g.canvas;
  const ready = await Promise.all(layersAt(e, t).map(async layer => {
    const source = layer.kind === 'video' ? await pictures.video(layer) : await pictures.image(layer);
    if (!source) throw Error('Replace the missing or unreadable layer ' + layer.name + ' and retry.');
    if (source instanceof HTMLVideoElement && seek && !await seek(source, layer.from + t - layer.start) && pictures.exporting)
      throw Error('A video frame did not load in time. Retry or replace ' + layer.name + '.');
    return { layer, source };
  }));
  if (frame !== pictures.frame) return;
  for (const { layer, source } of ready) {
    const [w, h] = source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.width, source.height];
    const { left, top, width, height } = layerBox(layer, W, H); const { shape } = layer.place;
    // Keep the middle of the original when the box has another shape.
    const scale = Math.max(width / w, height / h); const sw = width / scale, sh = height / scale;
    g.save();
    g.globalAlpha = layerOpacity(layer, t);
    if (shape !== 'plain') {
      g.beginPath();
      g.roundRect(left, top, width, height, Math.min(width, height) * (shape === 'circle' ? .5 : .08));
      g.clip();
    }
    g.drawImage(source, (w - sw) / 2, (h - sh) / 2, sw, sh, left, top, width, height);
    g.restore();
  }
}
