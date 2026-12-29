import type { Mark } from '@openhiggsfield/studio-core';
import { png } from '../../kit/paint.ts';
import type { PictureHistory } from '../../kit/picture-history.ts';
import type { PictureViewState } from '../../kit/picture-view.tsx';
import { readImage, type Layer, type Scene, type Tool } from './stack.ts';

export interface LayerFrame extends Scene {
  marks: Mark[];
  tool: Tool;
  size: number;
  brush: 'eraser' | 'brush';
  keyboard?: boolean;
  matte: boolean;
  what: 'quick' | 'any' | 'person' | 'exact';
}
type PackedFrame = Omit<LayerFrame,'layers'> & {layers: (Omit<Layer,'image'> & {image:number})[]};
export type LayersDraft = {
  name:string; assetId?:string; base:string; zoom:PictureViewState;
  history:PictureHistory<PackedFrame>; images:Blob[];
};
function mapHistory<T,U>(history:PictureHistory<T>,convert:(item:T)=>U):PictureHistory<U> {
  return {past:history.past.map(convert), present:convert(history.present), future:history.future.map(convert)};
}

// Canvases are not structured-clonable. Most edits share the same original
// pixels. Encode each distinct canvas once, including those reachable via redo.
export async function packHistory(history:PictureHistory<LayerFrame>) {
  const ids = new Map<HTMLCanvasElement,number>();
  const packed = mapHistory(history, frame => ({
    ...frame,layers:frame.layers.map(({image,...layer})=>{
      if (!ids.has(image)) ids.set(image,ids.size);
      return {...layer,image:ids.get(image)!};
    }),
  }));
  const images:Blob[]=[];
  for (const image of ids.keys()) images.push(await png(image));
  return {history:packed,images};
}
export async function unpackHistory(draft:LayersDraft) {
  const images:HTMLCanvasElement[]=[];
  for(const blob of draft.images) images.push(await readImage(blob));
  const history=mapHistory(draft.history,frame=>({
    ...frame,layers:frame.layers.map(({image,...layer})=>{
      const canvas=images[image];
      if (!canvas) throw Error('A layer is missing. Open a saved layered file instead.');
      return {...layer,image:canvas};
    }),
  }));
  const original=history.present.layers.find(item=>item.id===draft.base);
  if (!original) throw Error('The base picture is missing. Open a saved layered file instead.');
  return {name:draft.name,assetId:draft.assetId,zoom:draft.zoom,original,scene:history.present,history};
}
