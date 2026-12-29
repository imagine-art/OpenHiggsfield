import Konva from 'konva';
import { asset, newEdit, newId, previewAsset, syncAnimatic, type Clip, type Edit } from '@openhiggsfield/studio-core';
import { browserSpeech } from '@openhiggsfield/providers';
import { ratioOf } from '../../../kit/local.ts';
import { run } from '../../../kit/studio.ts';
import { attach, secondsOf, type Attachment, type Draft, type Scene } from './draft.ts';

/** An original cut-paper backdrop with the same crop in preview and export. */
export async function illustration(d: Draft, i:number) {
  const ratio = ratioOf(d.aspect);
  const width = Math.round(1920*Math.min(1,ratio)), height = Math.round(width/ratio);
  const size = Math.min(width,height);
  const group = new Konva.Group({width,height,listening:false});
  const x = width/2, y = height*.37;
  const unit = size/100;
  try {
    group.add(new Konva.Rect({width,height,fillLinearGradientStartPoint:{x:0,y:0},fillLinearGradientEndPoint:{x:width,y:height},
      fillLinearGradientColorStops:[0,'#111321',.7,'#2a294a',1,'#141221']}));
    for(let k=0;k<16;k++) {
      const angle = k*Math.PI/8 + i*.42;
      const r = unit*(29+(k%3)*5);
      group.add(new Konva.Star({ x:x+r*Math.cos(angle),y:y+.72*r*Math.sin(angle),numPoints:4,innerRadius:unit*.5,outerRadius:unit*(1+k%3),
        rotation:k*7,fill:k%2 ? '#fff8e3' : d.colour }));
    }
    if (d.studio==='musical') {
      group.add(new Konva.Circle({x,y,radius:16*unit,fill:d.colour,stroke:'#0f0e20',strokeWidth:unit*.9}));
      for (const sign of [-1,1]) group.add(new Konva.Ellipse({x:x+sign*6*unit,y:y-2*unit,radiusX:1.3*unit,radiusY:2.8*unit,fill:'#111321'}));
      group.add(new Konva.Arc({x,y:y+unit,innerRadius:6*unit,outerRadius:7.4*unit,angle:140,rotation:20,fill:'#111321'}));
      group.add(new Konva.RegularPolygon({x:x+4*unit,y:y-16*unit,sides:3,radius:10*unit,rotation:16,fill:'#f9f3db',stroke:'#111321',strokeWidth:.8*unit}));
    } else {
      group.add(new Konva.RegularPolygon({x,y,sides:4+i%4,radius:20*unit,rotation:i*17,fill:d.colour,cornerRadius:unit}));
      group.add(new Konva.Text({x:0,y:y-8*unit,width,text:String(i+1).padStart(2,'0'),fontSize:16*unit,fontStyle:'bold',fontFamily:'sans-serif',fill:'#16162b',align:'center'}));
    }
    const canvas = group.toCanvas({x:0,y:0,width,height,pixelRatio:1});
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('The artwork could not be saved. Try a different picture.')),'image/png'));
  } finally { group.destroy(); }
}

export async function narrate(d:Draft,s:Scene,signal:AbortSignal,onStatus:(note:string)=>void) {
  if (!s.text.trim()) throw Error('Write a line for the narrator first.');
  const result = await run({model:browserSpeech,prompt:s.text,voice:d.voice,extras:{speed:d.speed}},'studios/'+d.studio,{signal,onStatus});
  signal.throwIfAborted();
  const blob = await asset(result?.assetId);
  if (!blob) throw Error(result?.error || 'The narrator could not finish. Retry or use your own recording.');
  return attach(blob,'Narration · '+s.text.slice(0,35));
}

export async function timeline(d: Draft,signal: AbortSignal) {
  const total = secondsOf(d.scenes);
  if (total>600 || !Number.isFinite(total)) throw Error('Keep the movie under ten minutes.');
  if (d.narration && d.narration.seconds>total+.001) throw Error('Use Fit to narration to keep the whole recording.');
  const assets = new Map<Blob, ReturnType<typeof previewAsset>>();
  const release = () => assets.forEach(a=>a.release());
  function clip(file: Attachment, length:number, start:number): Clip {
    let link = assets.get(file.blob);
    if (!link) { link=previewAsset(file.blob); assets.set(file.blob,link); }
    return {id:newId('clip'),name:file.name,kind:file.kind,from:0,assetId:link.id,start,length,full:file.seconds || length,volume:1};
  }
  const edit: Edit = { ...newEdit(d.name.trim() || 'My movie'),aspect:d.aspect,captions:[],captionStyle:d.style==='off' ? undefined : d.style };
  try {
    let at = 0;
    for (const [i,s] of d.scenes.entries()) {
      signal.throwIfAborted();
      if (s.seconds<=0 || (s.file?.kind==='video' && s.file.seconds < s.seconds+(s.from ?? 0)-.001)) throw Error('Check the length of scene '+(i+1)+'.');
      const frame = s.file ?? {blob:await illustration(d,i),name:'Illustration '+(i+1),kind:'image',seconds:0};
      const item = clip(frame,s.seconds,at);
      edit.clips.push({...item,from:s.from??0,framing:s.framing,volume:s.muted ? 0 : 1});
      if (s.text.trim() && d.style!=='off') edit.captions!.push({id:newId('cue'),text:s.text,start:at,length:s.seconds,shotId:item.id});
      if (s.speech && !d.narration) {
        if (s.speech.seconds > s.seconds+.001) throw Error('Make scene '+(i+1)+' longer to include the whole spoken line.');
        edit.sounds.push({...clip(s.speech,s.speech.seconds,at),follow:{shotId:item.id,delay:0}});
      }
      at = Math.round((at+s.seconds)*1000)/1000;
    }
    if (d.narration) edit.sounds.push({...clip(d.narration,d.narration.seconds,0),follow:{delay:0}});
    if (d.music) edit.sounds.push({...clip(d.music,d.music.seconds,0),follow:{delay:0},volume:d.volume/100});
    signal.throwIfAborted();
    return {edit:syncAnimatic(edit),release};
  } catch(e) { release(); throw e; }
}
