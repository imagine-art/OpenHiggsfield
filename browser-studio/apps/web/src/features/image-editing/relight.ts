// Point lighting adapted from rhinoc/xprite-lighter, src/normal-map-lighting.ts
// at 9324f3fd657086f8d0b01e144a52a015c864d929. MIT, see licenses/xprite-lighter.txt.
// Derive normals at measured depth resolution. Shade strips of the original
// instead of retaining a full-resolution RGB and normal pyramid in memory.
import type { Depth } from '@openhiggsfield/on-device';
import { surface } from '../../kit/paint.ts';

export interface Light { x:number; y:number; height:number; brightness:number; ambient:number; tint:string }
export const daylight: Light = { x:25,y:25,height:40,brightness:160,ambient:55,tint:'#ffe9c9' };
type Relief = Pick<Depth,'w'|'h'|'data'>;
const linear = (value:number) => {
  const channel = value/255;
  return channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055) ** 2.4;
};
const colors = Float32Array.from({length:256}, (_,i)=>linear(i));
const encoded = (value:number) => 255*(value<=.0031308 ? value*12.92 : 1.055*value**(1/2.4)-.055);

// Relighting replaces only RGB. The alpha channel and all unselected
// source pixels remain untouched.
export function shade(rgba:Uint8ClampedArray, width:number, height:number, top:number,
  depth:Relief, light:Light | undefined, mask?:Uint8ClampedArray) {
  const {w,h,data} = depth;
  const channel = (x:number,y:number) => data[Math.min(h-1,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x))]!;
  const rgb = [1,3,5].map(i=>colors[parseInt(light?.tint.slice(i,i+2)??'ff',16)]!);
  const z = (light?.height ?? 40)/100;
  const ambient = (light?.ambient ?? 0)/100;
  const power = (light?.brightness ?? 0)/100;
  const span = Math.max(width,height);
  for (let i=0;i<rgba.length;i+=4) {
    const coverage = mask ? mask[i+3]!/255 : 1;
    if (!coverage || !rgba[i+3]) continue;
    const x = i/4 % width, y = top+Math.floor(i/4/width);
    const u = Math.floor((x+.5)*w/width), v = Math.floor((y+.5)*h/height);
    if (!light) {
      const value = channel(u,v);
      for(let c=i;c<i+3;c++) rgba[c] = rgba[c]!*(1-coverage)+value*coverage;
      continue;
    }
    const nx = (channel(u-1,v)-channel(u+1,v))/24;
    const ny = (channel(u,v+1)-channel(u,v-1))/24;
    const dx = (width*light.x/100-x)/span;
    const dy = (y-height*light.y/100)/span;
    const distanceSquared = dx*dx+dy*dy+z*z;
    const diffuse = Math.max(0,(nx*dx+ny*dy+z)/Math.sqrt((nx*nx+ny*ny+1)*distanceSquared));
    const direct = power*diffuse/(1+distanceSquared/.64);
    for(let c=0;c<3;c++) {
      const original = rgba[i+c]!;
      const lit = encoded(colors[original]!*(ambient+direct*rgb[c]!));
      rgba[i+c] = original*(1-coverage)+Math.min(255,lit)*coverage;
    }
  }
}
export async function lightPhoto(image:ImageBitmap, depth:Relief, light:Light | undefined,
  mask:CanvasRenderingContext2D | undefined, signal:AbortSignal, report:(s:string)=>void) {
  const {width,height} = image;
  const result = surface(width,height);
  result.drawImage(image,0,0);
  for (let top=0;top<height;top+=96) {
    signal.throwIfAborted();
    const rows = Math.min(96,height-top);
    const part = result.getImageData(0,top,width,rows);
    shade(part.data,width,height,top,depth,light,mask?.getImageData(0,top,width,rows).data);
    result.putImageData(part,0,top);
    report((light?'Lighting':'Mapping depth')+' · '+Math.round((top+rows)*100/height)+'%');
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return result.canvas;
}
