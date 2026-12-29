import type { Layer } from 'ag-psd';
import { Button, Dialog } from '@openhiggsfield/ui';
import { useRef, useState } from 'react';
import { png } from './render.ts';

interface Selection { name:string; read:()=>HTMLCanvasElement|undefined }
function safe(width:number,height:number) {
  return width>0 && height>0 && width<=5000 && height<=5000 && width*height<=12_000_000;
}
export async function psdSelections(file:Blob) {
  if (file.size>50_000_000) throw Error('Use a document under 50 MB.');
  const {readPsd,getCompositeCanvas,getLayerCanvas}=await import('ag-psd');
  const psd=readPsd(await file.arrayBuffer(),{useRawData:true,skipThumbnail:true,totalMemoryLimit:96_000_000});
  if (!safe(psd.width,psd.height) || psd.bitsPerChannel!==8 || psd.colorMode!==3)
    throw Error('Choose an 8-bit RGB document up to 12 megapixels and 5,000 pixels per side.');
  const choices:Selection[] = [{name:'Merged picture',read:()=>getCompositeCanvas(psd)}];
  let count=0;
  const walk=(items: Layer[], parent:string) => {
    for (const layer of items) {
      if (++count>100) throw Error('Use a document with at most 100 layers.');
      const name = parent + (layer.name || 'Layer '+count);
      if (layer.children) walk(layer.children,name+' / ');
      else if (safe((layer.right??0)-(layer.left??0),(layer.bottom??0)-(layer.top??0))) {
        choices.push({name,read:()=>getLayerCanvas(layer)});
      }
    }
  };
  walk(psd.children??[],'');
  return choices;
}

export function SelectLayer({pick}:{pick:(picture:Blob,name:string)=>void}) {
  const input = useRef<HTMLInputElement>(null);
  const [choices,list]=useState<Selection[]>([]);
  const [busy,wait]=useState(false);
  const [warning,warn]=useState('');
  async function open(file:File) {
    wait(true); warn('');
    try { list(await psdSelections(file)); }
    catch (error) { warn((error as Error).message.startsWith('Choose ') || (error as Error).message.startsWith('Use ') ?
      (error as Error).message : 'This document could not be read. Export a layer as an image and choose it instead.'); }
    finally { wait(false); }
  }
  async function use(choice:Selection) {
    wait(true);warn('');
    try {
      const canvas=choice.read();
      if (!canvas) throw Error();
      pick(await png(canvas),choice.name);
      list([]);
    } catch { warn('That layer has no readable pixels. Choose another layer or export it as a picture.'); }
    finally { wait(false); }
  }
  return <>
    <input hidden ref={input} type="file" accept=".psd,image/vnd.adobe.photoshop" onChange={event=>{
      const file=event.target.files?.[0];
      event.target.value='';
      if(file) void open(file);
    }}/>
    <Button size="small" busy={busy} onClick={()=>input.current?.click()}>Choose Photoshop layer</Button>
    {!choices.length && warning && <p role="alert">{warning}</p>}
    <Dialog open={!!choices.length} title="Choose your reference" onClose={()=>{list([]);warn('');}}>
      <p className="dim">Pick the merged picture to keep all effects, or use one layer’s pixels without masks or effects.</p>
      {choices.map((choice,i)=><button type="button" disabled={busy} className="menu-item" key={i} onClick={()=>void use(choice)}>{choice.name}</button>)}
      {warning && <p role="alert">{warning}</p>}
    </Dialog>
  </>;
}
