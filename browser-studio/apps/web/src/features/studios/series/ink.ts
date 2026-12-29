import type { Surface, Texture } from 'glfx';
import { movieSize, writeMovie } from '@openhiggsfield/on-device';
import { newEdit, newId, previewAsset, saveAnimatic } from '@openhiggsfield/studio-core';
import { Pictures, drawFrame, mixSound } from '../../../kit/edit-renderer/film.ts';
import { lengthOfMedia } from '../../../kit/duration.ts';
import type { Transfer } from './transfer.ts';

interface PrintSurface extends Surface {
  ink(strength:number): Surface;
  colorHalftone(x:number,y:number,angle:number,size:number): Surface;
  dotScreen(x:number,y:number,angle:number,size:number): Surface;
}

/** glfx is loaded only for browser filters. The same pass makes the still preview and every exported frame. */
export async function inkPass() {
  let fx:PrintSurface;
  try { fx=(await import('glfx')).default.canvas() as PrintSurface; }
  catch { throw Error('Enable graphics acceleration and reload to use browser styles.'); }
  let texture:Texture|undefined;
  return {
    apply(g:CanvasRenderingContext2D, doc:Transfer) {
      const {width:w,height:h}=g.canvas;
      if (!texture) texture=fx.texture(g.canvas);
      else texture.loadContentsOf(g.canvas);
      fx.draw(texture);
      const dot=Math.min(w,h)/120;
      if (doc.look==='paper') fx.dotScreen(w/2,h/2,.35,dot);
      else if (doc.look==='print') fx.colorHalftone(w/2,h/2,.35,dot);
      else {
        if (doc.look==='night') fx.hueSaturation(-.16,.32).brightnessContrast(-.1,.28);
        else fx.brightnessContrast(.08,.18).vibrance(.6);
        fx.ink(.67);
      }
      fx.update();
      if (fx.getContext('webgl')?.isContextLost()) throw Error('Graphics stopped responding. Close other tabs and try again.');
      g.save();
      g.globalAlpha=doc.level/100;
      g.drawImage(fx,0,0);
      g.restore();
    },
    dispose(){
      texture?.destroy();
      fx.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

export async function renderTransfer(doc:Transfer, source:Blob, signal:AbortSignal,
  progress:(note:string,fraction?:number)=>void) {
  if (!doc.clip) throw Error('Choose a source video.');
  const original=doc.mode==='local';
  const seconds=original?doc.clip.seconds:await lengthOfMedia(source,'video');
  if (seconds>45) throw Error('This result exceeds the audio editor limit. Open the original result in Library.');
  const input=previewAsset(source);
  const edit=newEdit();
  const pictures=new Pictures();
  pictures.exporting=true;
  const clip={id:newId('clip'),assetId:input.id,kind:'video' as const,name:doc.clip.name,start:0,from:0,length:seconds,full:seconds,volume:0};
  edit.clips=[clip];
  let soundInput:ReturnType<typeof previewAsset>|undefined;
  let filter:Awaited<ReturnType<typeof inkPass>>|undefined;
  try {
    progress('Reading the video');
    const video=await pictures.video(clip);
    if (!video?.videoWidth || !video.videoHeight) throw Error('This clip could not be decoded. Try another MP4 file.');
    const w=video.videoWidth,h=video.videoHeight;
    const ratio=w/h;
    const size=original?Math.round(doc.size*Math.max(ratio,1/ratio)):Math.max(w,h);
    if (size>4096 || size<2) throw Error('Choose a smaller output or crop the video before applying this look.');
    const canvas=Object.assign(document.createElement('canvas'),movieSize(ratio,size));
    const g=canvas.getContext('2d');
    if (!g) throw Error('This browser cannot draw video frames. Try an updated browser.');
    if (doc.sound==='replace' || doc.sound==='source') {
      const recording=doc.sound==='replace'?doc.recording:doc.clip;
      if (!recording) throw Error('Add a replacement recording first.');
      soundInput=previewAsset(recording.blob);
      edit.sounds.push({...clip,id:newId('clip'),kind:doc.sound==='replace'?'audio':'video',
        assetId:soundInput.id,volume:1,name:recording.name});
    }
    signal.throwIfAborted();
    const audio=await mixSound(edit,seconds);
    signal.throwIfAborted();
    if (original) filter=await inkPass();
    const blob=await writeMovie({canvas,seconds,fps:24,sound:audio,preferOpus:true,signal,
      draw:async (_,time)=>{
        await drawFrame(canvas,edit,Math.min(time,seconds-.001),pictures,true);
        signal.throwIfAborted();
        filter?.apply(g,doc);
      },onProgress:fraction=>progress(original?'Applying the look':'Writing the soundtrack',fraction)});
    return {blob,seconds,hasAudio:!!audio};
  } finally {
    filter?.dispose();
    pictures.dispose();
    input.release();
    soundInput?.release();
  }
}

export async function openTransfer(doc:Transfer, signal:AbortSignal) {
  if (!doc.result) throw Error('Render the clip before opening it in Editing Room.');
  const input=previewAsset(doc.result.blob);
  const pictures=new Pictures();
  const edit=newEdit(doc.title);
  try {
    const seconds=await lengthOfMedia(doc.result.blob,'video');
    const track={id:newId('clip'),assetId:input.id,kind:'video' as const,name:doc.title,
      start:0,from:0,length:seconds,full:seconds,volume:1};
    const source=await pictures.video(track);
    signal.throwIfAborted();
    if (!source?.videoWidth) throw Error('This video could not be opened. Download and check the source.');
    edit.aspect=source.videoWidth+':'+source.videoHeight;
    edit.clips.push(track);
    return await saveAnimatic(edit);
  } finally {pictures.dispose();input.release();}
}
