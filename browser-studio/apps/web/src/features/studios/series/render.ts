import { poseAt } from '@openhiggsfield/catalog';
import { drawScene, sceneFor, stagePicture } from '@openhiggsfield/scenes';
import { writeMovie } from '@openhiggsfield/on-device';
import { addCreation, asset, newEdit, newId, previewAsset, saveAnimatic, syncAnimatic } from '@openhiggsfield/studio-core';
import { picture } from '../../../kit/media.ts';
import { lengthOfMedia } from '../../../kit/duration.ts';
import { drawFrame, Pictures } from '../../../kit/edit-renderer/film.ts';
import { centered } from '../../../kit/framing.tsx';
import { selected, signature, type Episode, type Part, type Series, type Take } from './script.ts';

function dialogue(g: CanvasRenderingContext2D, name: string, text: string, photo?: ImageBitmap) {
  const { width:w,height:h } = g.canvas;
  const unit = Math.min(w,h);
  const pad = unit*.042;
  const icon = portraitSpan(photo,unit);
  const start = pad*2+icon;
  const space = w-start-pad*2;
  const size = unit*.045;
  const rows: string[] = [];
  let line = '';
  g.font = '550 '+size+'px "Inter Variable",sans-serif';
  for (const word of text.trim().split(/(\s+)/)) {
    if (g.measureText(line+word).width > space && line.trim()) { rows.push(line.trim()); line=''; }
    for (const character of word) {
      if (g.measureText(line+character).width > space) { rows.push(line.trim()); line=''; }
      line += character;
    }
  }
  if (line.trim()) rows.push(line.trim());
  const dy = size*1.34;
  const height = Math.max(rows.length*dy+(name?dy:0),icon)+pad*1.65;
  if (height > h*.55) throw Error('This line fills the screen. Split it into shorter lines, then retry.');
  const top = h-height-pad;
  g.fillStyle = 'rgba(14,17,28,.86)';
  g.beginPath(); g.roundRect(pad,top,w-pad*2,height,pad*.6); g.fill();
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  const y = top+(height-(rows.length+(name?1:0)-1)*dy)/2;
  rows.forEach((row,i) => g.fillText(row,start,y+dy*(i+(name?1:0)),space));
  if (name) {
    g.font = '800 '+size*.78+'px "Inter Variable",sans-serif';
    g.fillStyle = '#e5fe92'; g.fillText(name,start,y,space);
  }
  if (photo) {
    const side = Math.min(photo.width,photo.height), to = icon-pad*.75;
    const x = pad*2, y = top+(height-to)/2;
    g.save(); g.beginPath(); g.roundRect(x,y,to,to,pad*.4); g.clip();
    g.drawImage(photo,(photo.width-side)/2,(photo.height-side)/2,side,side,x,y,to,to);
    g.restore();
  }
}
const portraitSpan = (photo:ImageBitmap|undefined, size:number) => photo ? size*.195 : 0;

/** In-browser animatics. The 3D stage moves independently from the dialogue plates. */
export async function renderScene(show:Series, part:Part, signal:AbortSignal, progress:(n:number)=>void):Promise<Take> {
  const lines = part.lines.length ? part.lines : [{role:'',text:part.action}];
  if (!part.title.trim()) throw Error('Enter a location or scene title, then retry.');
  if (lines.some(line => !line.text.trim())) throw Error('Enter the missing dialogue or scene action, then retry.');
  if (lines.length > part.seconds) throw Error('Give every line at least one second, then retry.');
  if (show.output==='image' && lines.length > 1) throw Error('Choose video or keep one line for a single still.');
  const portraits = new Map<string,ImageBitmap>();
  const pictures = new Pictures();
  const background = part.backdrop && previewAsset(part.backdrop.blob);
  const edit = newEdit();
  pictures.exporting = true;
  let prop:ImageBitmap|undefined;
  try {
    if (background && part.backdrop) {
      const video = part.backdrop.blob.type.startsWith('video/');
      const full = video ? await lengthOfMedia(part.backdrop.blob,'video') : part.seconds;
      edit.clips.push({id:newId('clip'),assetId:background.id,kind:video?'video':'image',name:part.backdrop.name,
        start:0,from:0,length:part.seconds,full,volume:0,framing:centered});
    }
    if (part.prop) prop = await picture(part.prop.blob);
    for (const {role} of lines) {
      const actor = show.cast.find(c => c.id===role);
      if (!actor && role) throw Error('Choose a character for each line.');
      if (actor?.reference && !portraits.has(role)) portraits.set(role,await picture(actor.reference.blob));
    }
    await document.fonts.ready;
    const canvas = document.createElement('canvas');
    const long = show.quality===480 ? 854 : 1920;
    const vertical = show.aspect==='9:16';
    canvas.width = vertical ? show.quality : long;
    canvas.height = vertical ? long : show.quality;
    const g = canvas.getContext('2d');
    if (!g) throw Error('This browser cannot draw the scene.');
    const scene = sceneFor(part.title, part.action);
    scene.mood = show.mood || scene.mood;
    if (part.world) scene.world = part.world;
    const draw = async (t:number,seconds:number) => {
      const pose = poseAt(part.move,t,show.pace);
      if (background) {
        await drawFrame(canvas,edit,Math.min(seconds,part.seconds-.001),pictures,true);
      } else for (let n=0; n<200; n++) {
        signal.throwIfAborted();
        const state = drawScene(canvas,scene,{pose,time:seconds*show.pace});
        if (state==='drawn') break;
        if (state==='never' || n===199) throw Error('This scene needs WebGL 2. Enable graphics acceleration and retry.');
        await new Promise(resolve => setTimeout(resolve,25));
      }
      if (part.prop && prop) {
        const {x,y,size} = part.prop;
        const scale = Math.min(canvas.width/prop.width,canvas.height/prop.height)*size/100;
        const w=prop.width*scale,h=prop.height*scale;
        g.drawImage(prop,(canvas.width-w)*x/100,(canvas.height-h)*y/100,w,h);
      }
      const line = lines[Math.min(lines.length-1,Math.floor(lines.length*seconds/part.seconds))]!;
      dialogue(g,show.cast.find(c=>c.id===line.role)?.name ?? '',line.text,portraits.get(line.role));
    };
    const file = show.output==='image'
      ? await draw(.5,part.seconds/2).then(()=>stagePicture(canvas))
      : await writeMovie({ canvas,draw,seconds:part.seconds,fps:24,signal,onProgress:progress });
    signal.throwIfAborted();
    const saved = await addCreation(file,{ kind:show.output, prompt:part.title,
      from:'studios', modelName:'Original Series', aspect:show.aspect,
      ...(show.output==='video' ? { duration:String(part.seconds) } : {}) });
    return { file,id:crypto.randomUUID(),key:signature(show,part),assetId:saved.assetId };
  } finally {
    for (const image of portraits.values()) image.close();
    pictures.dispose();
    background?.release();
    prop?.close();
  }
}

export async function timeline(show:Series, episode:Episode) {
  const files: ReturnType<typeof previewAsset>[] = [];
  try {
    const edit = { ...newEdit(show.title+' · '+episode.title), aspect:show.aspect };
    let at=0;
    for (const [i,scene] of episode.scenes.entries()) {
      const take = selected(show,scene);
      if (!take) throw Error('Render scene '+(i+1)+' first.');
      let assetId = take.assetId;
      if (!assetId || !await asset(assetId)) {
        // A take outlives a purged Library entry. Keep the episode playable.
        const media = previewAsset(take.file); files.push(media);
        assetId = media.id;
      }
      const start = at; at += scene.seconds;
      const shotId = newId('clip');
      edit.clips.push({ id:shotId,assetId,kind:show.output, start,from:0,
        name:scene.title,length:scene.seconds,full:scene.seconds,volume:0 });
      if (scene.recording) {
        const full = await lengthOfMedia(scene.recording.blob,'audio');
        const media = previewAsset(scene.recording.blob);
        files.push(media);
        edit.sounds.push({id:newId('clip'),assetId:media.id,kind:'audio',name:scene.recording.name,start,from:0,
          length:Math.min(full,scene.seconds),full,volume:1,follow:{shotId,delay:0}});
      }
    }
    return await saveAnimatic(syncAnimatic(edit));
  } finally { files.forEach(file=>file.release()); }
}
