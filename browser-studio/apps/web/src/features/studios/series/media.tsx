import { Button, Field, Range } from '@openhiggsfield/ui';
import { MediaButton } from '../../../kit/media-pick.tsx';
import type { Media } from '../../../kit/media.ts';
import { type Artwork, type Part, type Series } from './script.ts';
import { useEffect, useState } from 'react';

export function useAsset(blob?:Blob) {
  const [url, change] = useState('');
  useEffect(() => {
    if (!blob) { change(''); return; }
    const url = URL.createObjectURL(blob);
    change(url);
    return () => URL.revokeObjectURL(url);
  },[blob]);
  return url;
}

function artwork(file:Media):Artwork {
  URL.revokeObjectURL(file.url);
  return {id:crypto.randomUUID(),name:file.name,blob:file.blob};
}
export function SceneMedia({show,scene,patch}:{show:Series;scene:Part;patch:(value:Partial<Part>)=>void}) {
  const choices = (field:'backdrop'|'prop')=>{
    const files = new Map<string,Artwork>();
    for (const episode of show.episodes) for (const row of episode.scenes) {
      const source = row[field];
      if (source) files.set(source.id,source);
    }
    if (!files.size) return null;
    const label = field==='prop'?'prop':'background';
    return <Field label={'Reuse a '+label}><select className="input" value={scene[field]?.id ?? ''} onChange={e=>{
      const art = files.get(e.target.value);
      if (field==='prop') patch({prop:art ? {...art,x:50,y:30,size:36} : undefined});
      else patch({backdrop:art});
    }}>
      <option value="">No custom {label}</option>
      {[...files.values()].map(file=><option key={file.id} value={file.id}>{file.name}</option>)}
    </select></Field>;
  };
  const sound = useAsset(scene.recording?.blob);
  const prop = scene.prop;
  return <div className="stack series-media">
    <strong>Scene media</strong>
    <div className="row wrap">
      <MediaButton label="Background picture" accept="image" onPick={([file])=>file && patch({backdrop:artwork(file)})}>Picture</MediaButton>
      <MediaButton label="Background video" accept="video" onPick={([file])=>file && patch({backdrop:artwork(file)})}>Silent clip</MediaButton>
      {scene.backdrop && <Button size="small" onClick={()=>patch({backdrop:undefined})}>Use 3D location</Button>}
    </div>
    {choices('backdrop')}
    {scene.backdrop && <small>Backgrounds fill the frame. Clips play from the start without sound and hold their last frame.</small>}
    <div className="row wrap">
      <MediaButton label="Choose prop" accept="image" onPick={([file])=>file && patch({prop:{...artwork(file),x:50,y:30,size:36}})}>{prop?'Replace prop':'Add prop'}</MediaButton>
      {prop && <Button size="small" onClick={()=>patch({prop:undefined})}>Remove prop</Button>}
    </div>
    {choices('prop')}
    {prop && <>
      <Range label="Prop left to right" min={0} max={100} value={prop.x} onChange={x=>patch({prop:{...prop,x}})}/>
      <Range label="Prop top to bottom" min={0} max={100} value={prop.y} onChange={y=>patch({prop:{...prop,y}})}/>
      <Range label="Prop size" min={5} max={100} value={prop.size} show={prop.size+'%'} onChange={size=>patch({prop:{...prop,size}})}/>
    </>}
    <div className="row wrap">
      <MediaButton label="Scene recording" accept="audio" onPick={([file])=>file && patch({recording:artwork(file)})}>{scene.recording?'Replace recording':'Add recording'}</MediaButton>
      {scene.recording && <Button size="small" onClick={()=>patch({recording:undefined})}>Remove recording</Button>}
    </div>
    {sound && <><audio src={sound} controls aria-label="Scene recording preview"/><small>Plays in the full episode from the start of this scene, trimmed to its length. Individual takes are silent.</small></>}
  </div>;
}

export function LocationPreview({scene}:{scene:Part}) {
  const src = useAsset(scene.backdrop?.blob);
  return src && (scene.backdrop?.blob.type.startsWith('video/') ?
    <video aria-label="Background clip" controls playsInline muted src={src}/> :
    <img src={src} alt="Scene background"/>);
}
export function PropPreview({scene}:{scene:Part}) {
  const src = useAsset(scene.prop?.blob);
  const prop = scene.prop;
  if (!prop || !src) return null;
  return <img src={src} alt="Scene prop" style={{position:'absolute',pointerEvents:'none',
    top:prop.y+'%',left:prop.x+'%',width:'auto',height:'auto',maxWidth:prop.size+'%',maxHeight:prop.size+'%',
    transform:'translate(-'+prop.x+'%,-'+prop.y+'%)'}}/>;
}
