import type { Shot } from '@openhiggsfield/contracts';
import { moveId } from '@openhiggsfield/catalog';
import { previewSize, shotDrawing } from '@openhiggsfield/studio-core';
import { toast } from '@openhiggsfield/ui';
import { cameraPose, clipLevel } from './playback.ts';
import { paint } from '../../kit/paint.ts';
import { useEffect, useRef, useState } from 'react';
import { useAsset } from '../../kit/live.ts';
import { Art } from '../../kit/scene.tsx';

const SIZE = { wide: 'dunes walk horizon', medium: 'person portrait jacket', 'close-up': 'face portrait eye', insert: 'product object close' };
/** What a shot shows right now: its clip, its picture, or a drawn stand-in. `t` moves the camera from 0 to 1. */
export function ShotView({ shot, t, playing = false, className = '', guides = false }: { shot: Shot; t?: number; playing?: boolean; className?: string; guides?: boolean }) {
  const image = useAsset(shot.imageId ?? shot.guideId); const video = useAsset(shot.videoId); const film = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);
  const failed = useRef(false);
  const level = clipLevel(shot);
  useEffect(() => {
    const player = film.current;
    if (player && guides) player.volume = level;
  }, [video, guides, level]);
  useEffect(() => {
    const v = film.current;
    if (!v || !loaded || t === undefined) return;
    const want = Math.min(t * shot.durationSec, Math.max(0, v.duration - .03));
    const hold = t * shot.durationSec >= v.duration;
    if (!playing || hold) v.pause();
    if (Math.abs(v.currentTime - want) > (playing ? .25 : .01)) v.currentTime = want;
    if (playing && !hold && v.paused && !v.ended && !failed.current) void v.play().catch(e => {
      if (e.name !== 'AbortError' && !failed.current) {
        failed.current = true;
        toast('Cannot play this clip. Try another video or scrub through the frames.', { bad: true });
      }
    });
  }, [t, playing, loaded, shot.durationSec, video]);
  const [ratio, setRatio] = useState(1); const drawing = guides && !playing ? shotDrawing(shot) : undefined;
  if (video) return <video ref={film} className={`shot-media ${className}`} src={video} muted={!guides} playsInline onLoadedMetadata={() => setLoaded(true)} />;
  if (image) { const p = t === undefined || shot.move === 'static' ? undefined : cameraPose(shot, t); return <span className={`shot-media shot-still ${className}`}><img src={image} alt="" onLoad={guides ? (e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight) : undefined} style={p ? { transform: `scale(${p.zoom}) translate(${p.x}%, ${p.y}%) rotate(${p.angle}deg)` } : undefined} />{drawing?.send && <canvas aria-hidden {...previewSize(ratio)} ref={(c) => {
    if (c) { const g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height); paint(g, drawing.marks); }
  }} />}</span>; }
  return <span className={`shot-media shot-draft ${className}`}><Art name={shot.id} about={SIZE[shot.framing]} move={moveId(shot.move)} {...(playing ? { live: true, seconds: shot.durationSec } : {})} /><em>Stand-in</em></span>;
}
