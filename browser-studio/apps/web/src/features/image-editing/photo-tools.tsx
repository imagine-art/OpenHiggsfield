import type { Depth, LocalModel } from '@openhiggsfield/on-device';
import { Range, Segments } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { picture } from '../../kit/media.ts';
import { png, surface } from '../../kit/paint.ts';
import { daylight, lightPhoto, type Light } from './relight.ts';

export type PhotoMode = 'cutout' | 'relight' | 'depth';
export interface PhotoSettings { subject:'quick'|'modnet'|'birefnet'; light:Light }
export const defaultPhoto:PhotoSettings = { subject:'quick',light:daylight };
export function photoModel(mode:PhotoMode, settings:PhotoSettings) {
  if (mode==='cutout') return {quick:'U²-NetP',modnet:'MODNet',birefnet:'BiRefNet lite'}[settings.subject];
  return mode==='depth' ? 'Depth Anything V2 Small' : 'Depth Anything V2 Small · Point light';
}

export function PhotoControls({mode,settings,change}:{ mode:PhotoMode; settings:PhotoSettings; change:(settings:PhotoSettings,key?:string)=>void }) {
  const {light,subject} = settings;
  const model:LocalModel|'quick' = mode==='cutout' ? subject : 'depth';
  const [notice,setNotice] = useState('');
  useEffect(()=>{
    let active = true;
    setNotice('');
    if (model!=='quick') void import('@openhiggsfield/on-device').then(k=>k.firstUse(model)).then(note=>{
      if (active) setNotice(note.text);
    }).catch(()=>{ if (active) setNotice('This tool downloads its model the first time you use it.'); });
    return ()=>{active=false;};
  },[model]);
  const place = (patch:Partial<Light>,key:string) => change({...settings,light:{...light,...patch}},key);
  return <>
    {mode==='cutout' ? <>
      <p className="dim small">Remove the background to make a transparent PNG. Use the brush to limit what stays visible, or leave it clear to find the whole subject.</p>
      <Segments label="Cutout method" value={subject} options={[[ 'quick','Quick'],['modnet','Portrait'],['birefnet','Detail']]}
        onChange={next=>change({...settings,subject:next})}/>
    </> : <p className="dim small">{mode==='depth'?'Make a depth map. Nearby objects appear brighter.':'Move a light over the measured surface of your picture.'} Leave the selection empty to use the whole picture.</p>}
    {mode==='relight' && <>
      <button className="retouch-light" type="button" aria-label="Place the light" title="Drag to position the light"
        style={{background:'radial-gradient(circle at '+light.x+'% '+light.y+'%, '+light.tint+', #383d4a 36%, #11141b 70%)'}}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);}}
        onPointerMove={e=>{
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const r=e.currentTarget.getBoundingClientRect();
          const pct=(v:number)=>Math.max(0,Math.min(100,Math.round(100*v)));
          place({x:pct((e.clientX-r.left)/r.width),y:pct((e.clientY-r.top)/r.height)},'light');
        }}
        onClick={e=>{
          if (!e.detail) {place({x:50,y:50},'light');return;}
          const r=e.currentTarget.getBoundingClientRect();
          place({x:Math.round(100*(e.clientX-r.left)/r.width),y:Math.round(100*(e.clientY-r.top)/r.height)},'light');
        }}/>
      <label className="row between">Light colour<input aria-label="Light colour" type="color" value={light.tint} onChange={e=>place({tint:e.target.value},'tint')}/></label>
      {([['x','Across',0,100],['y','Down',0,100],['height','Distance',5,100],['brightness','Power',0,400],['ambient','Room light',0,100]] as const).map(([key,label,min,max])=>
        <Range key={key} label={label} value={light[key]} min={min} max={max} onChange={v=>place({[key]:v},key)}/>)}
    </>}
    <p className="dim small">{model==='quick'?'Quick uses U²-NetP. It downloads 4.6 MB if the model is missing.':notice || 'Checking the first download for '+photoModel(mode,settings)+'…'}</p>
  </>;
}

export async function processPhoto(source:ImageBitmap, file:Blob, mask:CanvasRenderingContext2D|undefined, mode:PhotoMode, settings:PhotoSettings,
  depth:{current:Depth|undefined}, signal:AbortSignal, report:(text:string)=>void) {
  const kit = await import('@openhiggsfield/on-device');
  const progress = (part:number,label:string)=>report(label+' · '+Math.round(part*100)+'%');
  signal.throwIfAborted();
  if (mode==='cutout') {
    const foreground = await kit.cutOut(file,{quick:settings.subject==='quick',fine:settings.subject==='birefnet',signal,onProgress:progress});
    signal.throwIfAborted();
    const subject = await picture(foreground);
    try {
      const {width,height} = source;
      const ctx = surface(width,height);
      ctx.drawImage(subject,0,0,width,height);
      if (mask) { ctx.globalCompositeOperation='destination-in'; ctx.drawImage(mask.canvas,0,0); }
      return png(ctx.canvas);
    } finally { subject.close(); }
  }
  depth.current ??= await kit.measureDepth(source,progress,signal);
  signal.throwIfAborted();
  return png(await lightPhoto(source,depth.current,mode==='relight'?settings.light:undefined,mask,signal,report));
}
