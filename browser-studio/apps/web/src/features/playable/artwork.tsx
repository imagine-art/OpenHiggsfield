import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, toast } from '@openhiggsfield/ui';
import { MediaButton } from '../../kit/media-pick.tsx';
import { picture, type Media } from '../../kit/media.ts';
import { maximumImage, type Project } from './project.ts';

type Slot = 'backdrop' | 'icon';
function crop(source: ImageBitmap | HTMLVideoElement, slot: Slot) {
  const w = 'videoWidth' in source ? source.videoWidth : source.width;
  const h = 'videoHeight' in source ? source.videoHeight : source.height;
  if (!w || !h) throw Error('Pick a readable frame.');
  const canvas = document.createElement('canvas');
  canvas.width = slot === 'backdrop' ? 720 : 480;
  canvas.height = slot === 'backdrop' ? 1280 : 480;
  const scale = Math.max(canvas.width/w,canvas.height/h);
  canvas.getContext('2d')!.drawImage(source,(canvas.width-w*scale)/2,(canvas.height-h*scale)/2,w*scale,h*scale);
  const data = canvas.toDataURL('image/webp',.88);
  if (data.length>maximumImage || !data.startsWith('data:image/')) throw Error('Try a smaller image.');
  return data;
}
export function Artwork({project, patch}: {project: Project; patch: (value: Partial<Project>) => void}) {
  const [clip, show] = useState<Media>();
  const video = useRef<HTMLVideoElement>(null);
  const [ready, enable] = useState(false);
  const [pending, wait] = useState(false);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); },[clip]);
  async function choose(file: Media,slot: Slot) {
    wait(true);
    try {
      const image = await picture(file.blob);
      try { patch({[slot]:crop(image,slot)}); } finally { image.close(); }
    } catch { toast('Choose a readable picture under 100 MB.',{bad:true}); }
    finally { URL.revokeObjectURL(file.url); wait(false); }
  }
  return <>
    <fieldset className="play-art" disabled={pending}>
      {(['icon','backdrop'] as const).map(slot => {
        const title = slot==='icon' ? project.mode==='apps'?'Icon':'Token' : 'Backdrop';
        return <div className="row wrap" key={slot}>
          {project[slot] && <img src={project[slot]} alt={title}/>}
          <MediaButton accept="image" label={'Choose '+title} onPick={files=>void choose(files[0]!,slot)}>{project[slot]?'Replace':'Add'} {title.toLowerCase()}</MediaButton>
          {project[slot] && <Button tone="plain" size="small" aria-label={'Remove '+title} onClick={()=>patch({[slot]:''})}>Remove</Button>}
        </div>;
      })}
      <MediaButton accept="video" label="Pick a video frame" onPick={files=>{enable(false);show(files[0]);}}>Pick a video frame</MediaButton>
    </fieldset>
    <Dialog open={!!clip} title="Pause on a frame" onClose={()=>show(undefined)}>
      <div className="stack">
        <video ref={video} src={clip?.url} controls muted playsInline onLoadedData={()=>enable(true)} onError={()=>{toast('Choose a video this browser can play.',{bad:true});show(undefined);}}/>
        <Button disabled={!ready} tone="lime" onClick={()=>{
          try { patch({backdrop:crop(video.current!,'backdrop')}); show(undefined); }
          catch { toast('Pause on another frame and try again.',{bad:true}); }
        }}>Use this backdrop</Button>
      </div>
    </Dialog>
  </>;
}
