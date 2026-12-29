import { useEffect, useRef, useState } from 'react';
import { lengthOf, type Edit } from '@openhiggsfield/studio-core';
import { Button, Dialog, Range } from '@openhiggsfield/ui';
import { Pictures, drawFrame } from '../../../kit/edit-renderer/film.ts';
import { playTimeline } from '../../../kit/edit-renderer/transport.ts';
import { ratioOf } from '../../../kit/local.ts';
import { clock } from '../../../kit/media.ts';

export function Preview({edit,position,close}:{edit:Edit;position:number;close:(time:number)=>void}) {
  const total = lengthOf(edit);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pictures] = useState(()=>new Pictures());
  const [playing,play] = useState(false);
  const [error,warn] = useState('');
  const [time,seek] = useState(Math.min(position,total));
  const ratio = ratioOf(edit.aspect);
  useEffect(()=>()=>pictures.dispose(),[pictures]);
  useEffect(()=>{
    if (playing || !canvas.current) return;
    void drawFrame(canvas.current, edit, Math.min(total-.001,time),pictures,true).catch(e=>warn(e.message));
  },[edit,time,playing,pictures,total]);
  useEffect(()=>{
    if (!playing || !canvas.current) return;
    warn('');
    return playTimeline({edit,canvas:canvas.current,pictures,from:time,tick:seek,
      end:message=>{ play(false); if(message)warn(message); }});
  },[playing,edit,pictures]);
  return <Dialog open title="Preview movie" width={800} onClose={()=>close(time)}>
    <div className="guided-review stack">
      <canvas ref={canvas} aria-label="Movie preview" width={Math.round(1280*Math.min(1,ratio))} height={Math.round(1280/Math.max(1,ratio))}/>
      <Range label="Playback position" min={0} max={total} step={.01} value={time}
        show={clock(time)+' / '+clock(total)} onChange={v=>{play(false);seek(v)}}/>
      <div className="row wrap">
        <Button tone="lime" onClick={()=>play(!playing)}>{playing ? 'Pause movie' : 'Play movie'}</Button>
        <Button onClick={()=>{play(false);seek(0)}}>Back to start</Button>
        <Button onClick={()=>close(time)}>Keep editing</Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  </Dialog>;
}
