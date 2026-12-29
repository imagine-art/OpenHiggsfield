import { strToU8, zipSync } from 'fflate';
import { roblox, schematic } from './blocks.ts';
import { hosts } from './desk.ts';
import { png, type Artwork } from './render.ts';
import { afterEffects, colour, figmaCode } from './native.ts';
import { timeline } from './timeline.ts';
import openreelNotice from './vendor/openreel.LICENSE.txt?raw';

async function photoshop(art:Artwork) {
  const {writePsd} = await import('ag-psd');
  const {width,height,source,fontSize,x,y} = art;
  return writePsd({width,height,canvas:art.preview,children:art.layers.map(layer=>({
    ...layer,
    ...(layer.name === 'Caption' ? {text:{
      text:source.title,transform:[1,0,0,1,x,y+Math.round(fontSize*.35)],
      style:{font:{name:'Arial-BoldMT'},fontSize,fillColor:colour(source.ink)},
    }} : {}),
  }))});
}

async function blender(art:Artwork) {
  const {Group,Mesh,MeshBasicMaterial,PlaneGeometry,CanvasTexture,SRGBColorSpace,DoubleSide} = await import('three');
  const {GLTFExporter} = await import('three/addons/exporters/GLTFExporter.js');
  const scene = new Group();
  const panels = art.layers.map(({name,canvas},i)=>{
    const map = new CanvasTexture(canvas);
    map.colorSpace=SRGBColorSpace;
    const material = new MeshBasicMaterial({map,side:DoubleSide,transparent:i>0});
    const mesh = new Mesh(new PlaneGeometry(art.width/500,art.height/500),material);
    mesh.position.z = i*.005;
    mesh.name = material.name = name;
    return mesh;
  });
  scene.add(...panels);
  try {
    const glb = await new GLTFExporter().parseAsync(scene,{binary:true});
    if (!(glb instanceof ArrayBuffer)) throw Error('The model could not be packed.');
    return glb;
  } finally {
    for (const mesh of panels) {
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
  }
}

export async function packageArtwork(art:Artwork):Promise<[Blob,string]> {
  const {host,source} = art;
  if(host==='slack') return [await png(art.preview),'studio.png'];
  if(host==='photoshop') return [new Blob([await photoshop(art)],{type:'image/vnd.adobe.photoshop'}),'studio.psd'];
  if(host==='blender') return [new Blob([await blender(art)],{type:'model/gltf-binary'}),'studio.glb'];
  if(host==='minecraft' && art.tiles) return [new Blob([new Uint8Array(await schematic(art.tiles))]),'studio.schem'];
  if(host==='roblox' && art.tiles) return [new Blob([roblox(art.tiles)],{type:'application/xml'}),'studio.rbxmx'];

  const files:Record<string,Uint8Array> = {};
  for (const {name,canvas} of art.layers) files[name+'.png']=new Uint8Array(await (await png(canvas)).arrayBuffer());
  if(host==='figma') files['code.js'] = strToU8(figmaCode(art));
  else if(host==='after-effects') files['Import.jsx'] = strToU8(afterEffects(art));
  else if(host==='premiere-pro' || host==='davinci') {
    files['Studio.xml'] = strToU8(timeline(Object.keys(files),art.width,art.height,source.seconds));
    files['OpenReel-LICENSE.txt'] = strToU8(openreelNotice);
  }
  else throw Error('Select your destination again.');
  files['Instructions.txt'] = strToU8(hosts[host][3]);
  return [new Blob([new Uint8Array(zipSync(files,{level:0}))],{type:'application/zip'}),'studio-'+host+'.zip'];
}
