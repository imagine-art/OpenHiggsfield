import type { ModelSpec } from '@openhiggsfield/contracts';
import { picture } from '../../kit/media.ts';
import { png } from '../../kit/paint.ts';

export type Kind='image'|'video';
export type Size={width:number;height:number;seconds?:number};
export type Factor=2|4;
export const pictureFactors=Array.from({length:15},(_,i)=>2+i);
export const dimensions=({width,height}:Size)=>width+' × '+height;
export function canEnlarge(model:ModelSpec, kind:Kind) {
  if (model.output!==kind || !/upscal|enhance|crisp/i.test(model.id+' '+model.name)) return false;
  // The current OpenRouter adapter cannot use a local file for FLUX Video.
  if (kind==='video' && model.provider==='openrouter' && !/^google\/gemini-omni/.test(model.id)) return false;
  if (model.partial) return true; // Selecting one fetches its exact input schema.
  const s=model.slots;
  if (s.audio?.required || s.end?.required) return false;
  return kind==='video' ? s.video?.accept==='video' && !s.start?.required && !s.references?.required :
    !!(s.references?.accept==='image' || s.start?.accept==='image') && !s.video?.required &&
    !(s.start?.required && s.references?.required);
}
export function projected(size:Size, factor:number) {
  return {width:size.width*factor,height:size.height*factor};
}
export function resizeLimit(kind:Kind,size:Size) {
  const longest=Math.max(size.width,size.height), pixels=size.width*size.height;
  if (!Number.isSafeInteger(size.width) || !Number.isSafeInteger(size.height) || size.width<1 || size.height<1)
    return 'Choose a file with a valid width and height.';
  if (kind==='video') return longest>4096 || pixels>4096*2160 ?
    'Choose 2× or a smaller clip. Quick resize supports up to 8.8 million output pixels with sides up to 4096.' : '';
  return longest>16384 || pixels>32e6 ? 'Choose 2× or a smaller picture to stay under 32 million output pixels and 16,384 pixels per side.' : '';
}
export async function inspect(blob:Blob,kind:Kind,signal:AbortSignal):Promise<Size> {
  signal.throwIfAborted();
  if (kind==='image') {
    const image=await picture(blob);
    try { signal.throwIfAborted();return {width:image.width,height:image.height}; }
    finally {image.close();}
  }
  return new Promise((resolve,reject)=>{
    const el=document.createElement('video');
    const url=URL.createObjectURL(blob);
    const timeout=setTimeout(()=>finish(true),15000);
    const abort=()=>finish(true);
    function finish(failed=false) {
      const {videoWidth:width,videoHeight:height,duration:seconds}=el;
      el.onerror=el.onloadedmetadata=null;
      clearTimeout(timeout);
      signal.removeEventListener('abort',abort);
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(url);
      if (signal.aborted) reject(signal.reason);
      else if (failed || !width || !height || !Number.isFinite(seconds) || seconds<=0)
        reject(Error('Choose a playable clip with a known duration. Try an MP4 file.'));
      else resolve({width,height,seconds});
    }
    signal.addEventListener('abort',abort,{once:true});
    el.preload='metadata';
    el.onloadedmetadata=()=>finish();
    el.onerror=()=>finish(true);
    el.src=url;
  });
}
export async function resizePicture(blob:Blob,scale:number,signal:AbortSignal) {
  if (!pictureFactors.includes(scale)) throw Error('Choose a size from 2× to 16×.');
  const {Image}=await import('konva/lib/shapes/Image.js');
  signal.throwIfAborted();
  const image=await picture(blob);
  const node=new Image({image,width:image.width,height:image.height});
  try {
    signal.throwIfAborted();
    const problem=resizeLimit('image',projected(image,scale));
    if (problem) throw Error(problem);
    return await png(node.toCanvas({pixelRatio:scale,imageSmoothingEnabled:true}));
  } finally {node.destroy();image.close();}
}
