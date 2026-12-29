/*!
MIT License

Copyright (c) 2026 workingprototype and the Fuobe contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// The same quarter-second luma comparisons as the full studio's MIT hook checker.
// Samples give editing cues only. They cannot forecast audience behavior.
export interface Sample {
  time:number;
  brightness:number;
  contrast:number;
  change:number;
}
export interface OpeningReport {
  seconds:number;
  width:number;
  height:number;
  samples:Sample[];
  firstMotion:number|null;
  largestChange:Sample;
}
export function frameLuma(bytes:ArrayLike<number>) {
  const result=new Float32Array(Math.floor(bytes.length/4));
  for(let i=0;i<result.length;i++){
    const offset=i*4;
    result[i]=(bytes[offset]!*.299+bytes[offset+1]!*.587+bytes[offset+2]!*.114)/255;
  }
  return result;
}
export function sampleFrame(time:number,frame:Float32Array,previous?:Float32Array):Sample {
  if(!frame.length||(previous&&previous.length!==frame.length)) throw Error('Use frames with the same dimensions.');
  let sum=0,squares=0,change=0;
  for(let i=0;i<frame.length;i++){
    const value=frame[i]!;
    sum+=value;
    squares+=value*value;
    if(previous)change+=Math.abs(value-previous[i]!);
  }
  const brightness=sum/frame.length;
  return {time,brightness,contrast:Math.sqrt(Math.max(0,squares/frame.length-brightness*brightness)),change:change/frame.length};
}
export function openingTimes(duration:number) {
  if(!Number.isFinite(duration)||duration<=0)throw Error('Choose a playable video with a known duration.');
  const end=Math.min(3,Math.max(duration-.03,0));
  const times=[0];
  for(let index=1;index<=12&&index*.25<=end;index++)times.push(index*.25);
  if(end-times.at(-1)!>.01)times.push(end);
  return times;
}
export function summarize(samples:Sample[]){
  if(!samples.length)throw Error('No opening frames could be read.');
  return {
    firstMotion:samples.find(sample=>sample.change>=.03)?.time??null,
    largestChange:samples.reduce((max,next)=>next.change>max.change?next:max),
  };
}
export function nextFrame(video:HTMLVideoElement,signal:AbortSignal,time?:number) {
  return new Promise<void>((resolve,reject)=>{
    signal.throwIfAborted();
    const event=time===undefined?'loadeddata':'seeked';
    const timeout=setTimeout(failed,6000);
    function clear() {
      clearTimeout(timeout);
      video.removeEventListener(event,read);
      video.removeEventListener('error',failed);
      signal.removeEventListener('abort',stopped);
    }
    function read(){
      if(video.seeking||video.readyState<2)return;
      if(time!==undefined&&Math.abs(video.currentTime-time)>.02)return;
      clear();resolve();
    }
    function failed(){clear();reject(Error('The browser could not decode this clip. Try an MP4 or WebM file.'));}
    function stopped(){clear();reject(signal.reason);}
    video.addEventListener(event,read);
    video.addEventListener('error',failed);
    signal.addEventListener('abort',stopped);
    try {
      if(time===undefined)video.load();
      else video.currentTime=time;
    }catch{failed()}
  });
}

export async function measureOpening(blob:Blob,signal:AbortSignal,progress:(ratio:number)=>void):Promise<OpeningReport> {
  signal.throwIfAborted();
  const url=URL.createObjectURL(blob);
  const video=document.createElement('video');
  try {
    video.muted=true;
    video.playsInline=true;
    video.preload='auto';
    video.src=url;
    await nextFrame(video,signal);
    const width=video.videoWidth,height=video.videoHeight;
    if(!width||!height)throw Error('Choose a clip with a video track.');
    const times=openingTimes(video.duration);
    const surface=document.createElement('canvas');
    const scale=Math.min(1,160/Math.max(width,height));
    surface.width=Math.max(1,Math.round(width*scale));
    surface.height=Math.max(1,Math.round(height*scale));
    const ctx=surface.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Turn on canvas support in this browser and try again.');
    let previous:Float32Array|undefined;
    const samples:Sample[]=[];
    for (const time of times) {
      signal.throwIfAborted();
      if(time)await nextFrame(video,signal,time);
      ctx.drawImage(video,0,0,surface.width,surface.height);
      const frame=frameLuma(ctx.getImageData(0,0,surface.width,surface.height).data);
      samples.push(sampleFrame(time,frame,previous));
      previous=frame;
      progress(samples.length/times.length);
    }
    return {width,height,seconds:Math.min(3,video.duration),samples,...summarize(samples)};
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
