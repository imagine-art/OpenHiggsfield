import { Int16, Int32, write } from 'nbtify';
import { XmlWriter } from './vendor/xml.ts';

// Approximate swatches for preview only. Texture packs control the colours in the game.
const concrete = [
  ['black', 0x080a0f], ['gray', 0x36393d], ['light_gray', 0x7d7d73], ['white', 0xcfd5d6],
  ['brown', 0x603b1f], ['red', 0x8e2020], ['orange', 0xe06101], ['yellow', 0xf1af15],
  ['lime', 0x5ea919], ['green', 0x495b24], ['cyan', 0x157788], ['light_blue', 0x2389c6],
  ['blue', 0x2d2f8f], ['purple', 0x641f9c], ['magenta', 0xa9309f], ['pink', 0xd5658e],
] as const;
export type Tiles = {width:number; height:number; colours:number[]; blocks:Uint8Array};
export function sample(width:number,height:number,pixels:Uint8ClampedArray,minecraft:boolean): Tiles {
  const colours:number[] = [];
  const blocks = new Uint8Array(width*height);
  for (let n=0;n<blocks.length;n++) {
    const r = pixels[4*n]!, g = pixels[4*n+1]!, b = pixels[4*n+2]!;
    if (!minecraft) { colours.push((r<<16)+(g<<8)+b); continue; }
    let best = 0, distance = Infinity;
    concrete.forEach(([,rgb],i)=>{
      const diff = (r-(rgb>>16))**2 + (g-((rgb>>8)&255))**2 + (b-(rgb&255))**2;
      if (diff < distance) { best=i;distance=diff; }
    });
    colours.push(concrete[best]![1]);
    // Sponge v2 index x + z * width + y * width * length. One block deep, Y points up.
    blocks[(height-1-Math.floor(n/width))*width+n%width]=best;
  }
  return {width,height,colours,blocks};
}

export async function schematic({width,height,blocks}:Tiles) {
  const Palette = Object.fromEntries(concrete.map(([name],i)=>['minecraft:'+name+'_concrete',new Int32(i)]));
  // 16 palette entries all fit in one VarInt byte. DataVersion 3465 is Java 1.20.
  return write({
    Version:new Int32(2), DataVersion:new Int32(3465), Width:new Int16(width), Height:new Int16(height), Length:new Int16(1),
    Offset:new Int32Array(3), PaletteMax:new Int32(concrete.length), Palette, BlockData:blocks, BlockEntities:[], Entities:[],
  },{rootName:'Schematic',endian:'big',compression:'gzip'});
}

// Native XML model, with no executable script or network references. A horizontal run
// of a single colour is one anchored part to keep the number of objects down.
export function roblox({width,height,colours}:Tiles) {
  const writer = new XmlWriter();
  writer.open('roblox',{version:4}).open('Item',{class:'Model',referent:'RBX0'});
  writer.open('Properties').leaf('string','Studio mural',{name:'Name'}).close('Properties');
  for (let row=0;row<height;row++) {
    for (let col=0;col<width;) {
      const i=row*width+col;
      const rgb = colours[i]!;
      let count = 1;
      while (col+count < width && colours[i+count]===rgb) count++;
      writer.open('Item',{class:'Part',referent:'RBX'+(i+1)}).open('Properties');
      writer.leaf('string','Tile '+(i+1),{name:'Name'}).leaf('bool','true',{name:'Anchored'});
      writer.leaf('Color3uint8',0xff000000+rgb,{name:'Color3uint8'});
      writer.open('Vector3',{name:'size'}).leaf('X',count).leaf('Y',1).leaf('Z',0.5).close('Vector3');
      writer.open('CoordinateFrame',{name:'CFrame'}).leaf('X',col+count/2-width/2).leaf('Y',height-row-.5).leaf('Z',0);
      for(let a=0;a<3;a++) for(let b=0;b<3;b++) writer.leaf('R'+a+b,a===b?1:0);
      writer.close('CoordinateFrame').close('Properties').close('Item');
      col+=count;
    }
  }
  return writer.close('Item').close('roblox').toString();
}
