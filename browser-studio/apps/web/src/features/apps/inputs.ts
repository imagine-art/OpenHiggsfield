import type { AppData } from '@openhiggsfield/catalog';
import type { GenerateRequest, ModelSpec } from '@openhiggsfield/contracts';
import { input, type Media } from '../../kit/media.ts';

// Some sources have a required starting picture and an independent list of
// references. Other sources take all of the images as a single ordered list.
function placement(model:ModelSpec,count:number,endpoint:boolean) {
  const {start,references,end}=model.slots;
  const room=references?(references.list?references.max:Math.min(1,references.max)):0;
  if(endpoint)return start&&end&&!references?.required&&count===1?'start':null;
  if(end?.required)return null;
  if(!count)return start?.required||references?.required?null:'none';
  if(count===1&&start&&!references?.required)return 'start';
  if(!start?.required&&room>=count)return 'references';
  if(start&&room>=count-1&&count>1)return 'split';
  return null;
}

/** Match the form's file requirements before showing a model. */
export function fitsApp(app:AppData,model:ModelSpec):boolean {
  if(app.output!==model.output)return false;
  const cutout=/cutout|remove[-_ ]?(?:bg|background)|background[-_ ]?remov|birefnet|matting/i.test(model.id+' '+model.name);
  if(app.id==='image-background-remover'||app.id==='video-background-remover') {
    if(!cutout)return false;
  } else if(!model.promptKey)return false;
  const needed=app.inputs.filter(i=>!i.optional);
  const images=needed.filter(i=>i.type==='image'&&i.id!=='end').length;
  const slots=model.slots;
  if(needed.some(i=>i.type==='video') ? !slots.video : slots.video?.required)return false;
  if(needed.some(i=>i.type==='audio') ? !slots.audio : slots.audio?.required)return false;
  if(app.output==='audio'&&(!/sound|sfx|effect/i.test(model.id+' '+model.name)||model.voice))return false;
  return placement(model,images,needed.some(i=>i.id==='end'))!==null;
}

export function appFiles(app:AppData,model:ModelSpec,media:Record<string,Media|undefined>): Partial<GenerateRequest> {
  const files:Partial<GenerateRequest>={};
  const pictures=app.inputs.filter(i=>i.type==='image'&&i.id!=='end')
    .flatMap(i=>media[i.id]?[input(media[i.id])!]:[]);
  if(media.video)files.video=input(media.video);
  if(media.audio)files.audio=input(media.audio);
  if(media.end)files.end=input(media.end);
  const order=placement(model,pictures.length,Boolean(media.end));
  if(order==='start'||order==='split')files.start=pictures.shift()!;
  if(pictures.length)files.references=pictures;
  return files;
}
