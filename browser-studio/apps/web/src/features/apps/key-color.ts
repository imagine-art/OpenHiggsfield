import {nextFrame} from './opening.ts';

const fps=8;
export function removeColor(bytes:Uint8ClampedArray,color:string,amount:number){
  if(!/^#[a-f\d]{6}$/i.test(color)||!Number.isFinite(amount)||amount<0||amount>255)throw Error('Choose a color and a threshold between 0 and 255.');
  const rgb=parseInt(color.slice(1),16);
  const r=rgb>>16,g=(rgb>>8)&255,b=rgb&255;
  let clear=0;
  for(let i=0;i<bytes.length;i+=4){
    const distance=Math.sqrt((bytes[i]!-r)**2+(bytes[i+1]!-g)**2+(bytes[i+2]!-b)**2);
    const opacity=Math.min(1,Math.max(0,(distance-amount)/20));
    bytes[i+3]=bytes[i+3]!*opacity;
    if(bytes[i+3]===0)clear++;
  }
  return clear;
}
export function pickColor(pixels:ImageData,x:number,y:number){
  const pixel=4*(Math.max(0,Math.min(pixels.height-1,Math.floor(y)))*pixels.width+Math.max(0,Math.min(pixels.width-1,Math.floor(x))));
  return '#'+Array.from(pixels.data.slice(pixel,pixel+3),n=>n.toString(16).padStart(2,'0')).join('');
}
export type KeySource={pixels:ImageData;duration:number};
export interface KeySettings {color:string;amount:number;seconds:number;start:number}
export function sequence(duration:number,start:number,seconds:number){
  if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(start)||start<0||start>=duration||![1,2,4].includes(seconds))throw Error('Set a start time within your video and choose one, two or four seconds.');
  const count=Math.ceil(Math.min(duration-start,seconds)*fps);
  return Array.from({length:count},(_,i)=>start+i/fps);
}
async function openClip<T>(blob:Blob,signal:AbortSignal,run:(video:HTMLVideoElement,ctx:CanvasRenderingContext2D)=>Promise<T>){
  signal.throwIfAborted();
  const url=URL.createObjectURL(blob),video=document.createElement('video');
  try{
    video.preload='auto';video.playsInline=true;video.muted=true;video.src=url;
    await nextFrame(video,signal);
    if(!video.videoHeight||!video.videoWidth||!Number.isFinite(video.duration))throw Error('Choose a playable clip with a video track.');
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=Math.max(1,Math.round(video.videoWidth*ratio));
    canvas.height=Math.max(1,Math.round(video.videoHeight*ratio));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Allow canvas support in your browser.');
    return await run(video,ctx);
  }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
function frame(video:HTMLVideoElement,ctx:CanvasRenderingContext2D){
  const {width,height}=ctx.canvas;
  ctx.drawImage(video,0,0,width,height);
  return ctx.getImageData(0,0,width,height);
}
export async function readKeySource(blob:Blob,signal:AbortSignal){
  return openClip(blob,signal,async(video,g)=>({pixels:frame(video,g),duration:video.duration}));
}
export function extractSequence(blob:Blob,settings:KeySettings,signal:AbortSignal,onFrame:(count:number,total:number)=>void){
  return openClip(blob,signal,async(video,ctx)=>{
    const times=sequence(video.duration,settings.start,settings.seconds);
    const files:Record<string,Uint8Array>={};
    const {width,height}=ctx.canvas;
    const removed=[];
    for(const [i,time] of times.entries()){
      signal.throwIfAborted();
      if(time)await nextFrame(video,signal,time);
      const pixels=frame(video,ctx);
      removed.push(removeColor(pixels.data,settings.color,settings.amount));
      ctx.putImageData(pixels,0,0);
      const png=await new Promise<Blob>((resolve,reject)=>ctx.canvas.toBlob(blob=>blob?resolve(blob):reject(Error('The browser could not save the frame.')),'image/png'));
      files['frame-'+String(i+1).padStart(3,'0')+'.png']=new Uint8Array(await png.arrayBuffer());
      onFrame(i+1,times.length);
    }
    const {zipSync,strToU8}=await import('fflate');
    signal.throwIfAborted();
    files['sequence.json']=strToU8(JSON.stringify({...settings,width,height,times,fps,removed},null,2));
    return new Blob([Uint8Array.from(zipSync(files,{level:0}))],{type:'application/zip'});
  });
}
