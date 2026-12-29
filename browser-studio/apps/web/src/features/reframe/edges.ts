import { LOCAL_MODELS, providerById } from '@openhiggsfield/providers';
import type { PixelSize } from '@openhiggsfield/on-device';
import type { Framing } from '@openhiggsfield/studio-core';
import { cloudClip, cloudImage } from '../../kit/cloud-retouch.ts';
import { frameBox } from '../../kit/framing.tsx';
import { ratioOf } from '../../kit/local.ts';
import { picture, type Media } from '../../kit/media.ts';
import { png, surface } from '../../kit/paint.ts';
import { contextOf, isOn, pairedImageEdit, previewImageEdit } from '../../kit/studio.ts';

export type Fill = 'texture' | 'computer' | 'cloud';
type Report = (text:string) => void;
type Box = ReturnType<typeof frameBox>;
export interface Expansion { aspect:string; framing:Framing; fill:Fill; prompt:string }
export function bounds(size:PixelSize, target:PixelSize, frame:Framing): Box {
  if (frame.mode !== 'fit') throw Error('Choose Fit to see where the new edges will go.');
  const found = frameBox(size.width,size.height,target.width,target.height,frame);
  // Position after rounding the size. Independent half-pixel rounding can
  // otherwise crop the last row or column when aligned to the far edge.
  const width = Math.round(found.width), height = Math.round(found.height);
  const box = {left:Math.round((target.width-width)*frame.x/100),top:Math.round((target.height-height)*frame.y/100),width,height};
  if (box.width >= target.width && box.height >= target.height) throw Error('There is no empty space. Choose another shape or zoom out.');
  if (Math.min(box.width,box.height)<8) throw Error('Your source would be too narrow. Choose a closer shape.');
  return box;
}
const draw = (ctx:CanvasRenderingContext2D, source:CanvasImageSource, box:Box) =>
  ctx.drawImage(source,box.left,box.top,box.width,box.height);
function guides(size: PixelSize, box: Box) {
  const {width,height} = size;
  const image = surface(width,height), mask = surface(width,height);
  image.fillStyle = '#808080'; image.fillRect(0,0,width,height);
  mask.fillStyle = '#fff'; mask.fillRect(0,0,width,height);
  mask.clearRect(box.left,box.top,box.width,box.height);
  return {image,mask};
}
function blackCenter(mask:CanvasRenderingContext2D) {
  mask.globalCompositeOperation = 'destination-over';
  mask.fillStyle = '#000'; mask.fillRect(0,0,mask.canvas.width,mask.canvas.height);
}
async function paintedFrame(source: CanvasImageSource, size:PixelSize, box:Box, options:Expansion, signal:AbortSignal, report:Report) {
  const {image,mask} = guides(size,box);
  draw(image,source,box);
  if (options.fill === 'texture') {
    const {eraseArea} = await import('@openhiggsfield/on-device');
    return picture(await eraseArea(await png(image.canvas),mask.canvas,(_,s)=>report(s),'detail',signal));
  }
  blackCenter(mask);
  // Z-Image takes a 512px square. Both guides use the same rectangle,
  // which is removed before restoring the original in output coordinates.
  const square = options.fill === 'cloud' || pairedImageEdit();
  const scale = square ? 512/Math.max(size.width,size.height) : 1;
  const w = Math.round(size.width*scale), h = Math.round(size.height*scale);
  const x = square ? Math.floor((512-w)/2):0, y = square ? Math.floor((512-h)/2):0;
  const pad = (source:HTMLCanvasElement) => {
    if (!square) return png(source);
    const g = surface(512,512);
    g.fillStyle='#000'; g.fillRect(0,0,512,512);
    g.drawImage(source,x,y,w,h);
    return png(g.canvas);
  };
  const [input,guide] = await Promise.all([pad(image.canvas),pad(mask.canvas)]);
  const prompt = 'Continue the scene naturally across the gray borders, with matching perspective and light. '+options.prompt;
  const result = options.fill === 'cloud' ? await cloudImage(input,guide,prompt,signal,report) :
    await previewImageEdit(input,guide,prompt,signal,report,square ? .95 : undefined);
  const frame = await picture(result);
  if (!square) return frame;
  try {
    const sx = frame.width/512, sy = frame.height/512;
    return await createImageBitmap(frame,Math.round(x*sx),Math.round(y*sy),Math.round(w*sx),Math.round(h*sy));
  } finally { frame.close(); }
}
export function guideSettings(seconds:number, ratio:number) {
  if (seconds > 5.001 || seconds < .25) throw Error('Trim your clip to between a quarter of a second and five seconds for this model.');
  const block = (n:number) => Math.round(n/16)*16;
  return { width:block(512*Math.min(1,ratio)), height:block(512/Math.max(1,ratio)), frames:4*Math.ceil(seconds*4)+1 };
}
async function player(blob:Blob, signal:AbortSignal) {
  const {mediaEvent} = await import('@openhiggsfield/on-device');
  const url = URL.createObjectURL(blob);
  const video = Object.assign(document.createElement('video'),{muted:true,playsInline:true,preload:'auto'});
  const close = () => { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); };
  try {
    const ready = mediaEvent(video,'loadeddata',signal);
    video.src = url;
    await ready;
    return {video, close, async at(time:number) {
      signal.throwIfAborted();
      const t = Math.min(time,video.duration-.001);
      if (Math.abs(video.currentTime-t)>.00001) {
        const waiting = mediaEvent(video,'seeked',signal);
        video.currentTime = t;
        await waiting;
      }
      return video;
    }};
  } catch(e) { close(); throw e; }
}
async function wanBorders(blob:Blob, seconds:number, options:Expansion, signal:AbortSignal, report:Report) {
  if (!isOn('comfyui')) throw Error('Connect your computer with Wan VACE in Sources.');
  const {writeMovie} = await import('@openhiggsfield/on-device');
  const model = LOCAL_MODELS.find(m => m.id === 'wan-vace-edit');
  if (!model) throw Error('Reload the studio to refresh available video tools.');
  const size = guideSettings(seconds,ratioOf(options.aspect));
  const {width,height,frames} = size;
  const source = await player(blob,signal);
  let video:Blob, mask:Blob;
  try {
    const box = bounds({width:source.video.videoWidth,height:source.video.videoHeight},size,options.framing);
    const guidesForFrame = guides(size,box);
    blackCenter(guidesForFrame.mask);
    const params = {seconds:frames/16,fps:16,signal,requireFrameEncoding:true};
    video = await writeMovie({...params,canvas:guidesForFrame.image.canvas,draw:async (_,time) => {
      report('Preparing frame '+(Math.round(time*16)+1)+' of '+frames);
      draw(guidesForFrame.image,await source.at(time),box);
    }});
    mask = await writeMovie({...params,canvas:guidesForFrame.mask.canvas,draw:()=>{}});
  } finally { source.close(); }
  signal.throwIfAborted();
  const results = await providerById('comfyui')!.generate({model,
    video:{blob:video,name:'guide.mp4'},mask:{blob:mask,name:'mask.mp4'},
    prompt:'Extend the surrounding scene into the empty borders with continuous movement. '+options.prompt,
    extras:{width:String(width),height:String(height),frames:String(frames)}
  }, {...contextOf('comfyui'), signal, onStatus:report});
  const result = results.find(r=>r.kind==='video');
  if (!result) throw Error('The video model returned no clip. Check the model setup and retry.');
  return result.blob;
}
export async function expand(source:Media, options:Expansion, signal:AbortSignal, report:Report) {
  const kit = await import('@openhiggsfield/on-device');
  const target = kit.movieSize(ratioOf(options.aspect),source.kind==='image'?1920:1280);
  const {width,height} = target;
  if (source.kind === 'image') {
    const original = await picture(source.blob);
    try {
      const box = bounds(original,target,options.framing);
      const fill = await paintedFrame(original,target,box,options,signal,report);
      try {
        signal.throwIfAborted();
        const output = surface(width,height);
        output.drawImage(fill,0,0,width,height);
        output.clearRect(box.left,box.top,box.width,box.height);
        draw(output,original,box);
        return png(output.canvas);
      } finally { fill.close(); }
    } finally { original.close(); }
  }
  const info = await kit.inspectClip(source.blob,signal);
  const box = bounds(info,target,options.framing);
  let track:Awaited<ReturnType<typeof player>>|undefined;
  let plate:ImageBitmap|undefined;
  let cuts:number[]=[];
  try {
    if (options.fill==='texture') {
      const scan = await kit.scanCuts(source.blob,signal,part => report('Finding scene changes · '+Math.round(part*100)+'%'),{from:0,length:info.seconds});
      cuts = kit.selectCuts(scan.frames, info.seconds,27,.25,240);
    } else {
      if (options.fill === 'cloud' && (options.framing.x!==50 || options.framing.y!==50 || options.framing.zoom!==100))
        throw Error('Reset your framing and choose Fit for centered cloud expansion.');
      const result = options.fill==='cloud' ? await cloudClip(source.blob,options.aspect,signal,report)
        : await wanBorders(source.blob,info.seconds,options,signal,report);
      track = await player(result,signal);
      if (track.video.duration + .12 < info.seconds) throw Error('The generated clip was too short. Try a shorter clip.');
    }
    // Lock one synthetic plate per shot in offline texture mode. Wan and the
    // own-key route generate moving borders. Always use the original center
    // and source soundtrack, regardless of model output.
    return await kit.processClip(source.blob,signal,{
      size:() => target,
      async draw(ctx,video,index,{frames},time) {
        if (track) ctx.drawImage(await track.at(time),0,0,width,height);
        else {
          if (!plate || (cuts[0] !== undefined && time >= cuts[0])) {
            if (plate) { plate.close(); cuts.shift(); }
            plate = await paintedFrame(video,target,box,options,signal,report);
          }
          ctx.drawImage(plate,0,0,width,height);
        }
        draw(ctx,video,box);
        report('Saving frame '+(index+1)+' of '+frames);
      }
    });
  } finally { plate?.close(); track?.close(); }
}
