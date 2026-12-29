import { Group } from 'konva/lib/Group.js';
import { HSL } from 'konva/lib/filters/HSL.js';
import { surface } from '../../kit/paint.ts';

export const neutral = {hue:0, light:0, saturation:0};
export type Tone = typeof neutral;
const cache=new WeakMap<HTMLCanvasElement,{tone:Tone;image:HTMLCanvasElement}>();

/** Use Konva's RGB filter directly on pixels so the mask keeps its alpha. */
export function colourPixels(pixels:ImageData,tone:Tone) {
  const node=new Group({hue:tone.hue,luminance:tone.light/100,saturation:tone.saturation/100});
  try {
    if (typeof HSL !== 'function') throw Error('Colour controls need a newer copy of this editor.');
    HSL.call(node,pixels);
  } finally { node.destroy(); }
}
export function colourLayer(source:HTMLCanvasElement,tone?:Tone) {
  if (!tone || !(tone.light || tone.saturation || tone.hue)) return source;
  const cached=cache.get(source);
  if (cached?.tone===tone) return cached.image;
  const {width,height}=source;
  const g=surface(width,height);
  g.drawImage(source,0,0);
  const pixels=g.getImageData(0,0,width,height);
  colourPixels(pixels,tone);
  g.putImageData(pixels,0,0);
  cache.set(source,{tone,image:g.canvas});
  return g.canvas;
}
