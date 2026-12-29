import type { GenerateRequest, ModelSpec } from '@openhiggsfield/contracts';
import { Button, Field, Segments } from '@openhiggsfield/ui';
import { useGenerator, type ModelSettings } from './generator.tsx';
import type { Part, Series } from './script.ts';

export interface SceneBrief {kind:'image'|'video';prompt?:string;settings:ModelSettings}
const acceptsText = (m:ModelSpec)=>m.provider!=='browser-image' && !!m.promptKey &&
  Object.values(m.slots).every(slot=>!slot?.required);

/** The standard caption renderer can use a new image or clip in place of its built-in stage. */
export function CreateScene({show,scene,patch,make}:{
  show:Series;scene:Part;patch:(value:Partial<Part>)=>void;make:(request:GenerateRequest)=>void;
}) {
  const brief:SceneBrief=scene.brief ?? {kind:'image',settings:{}};
  const update=(change:Partial<SceneBrief>)=>patch({brief:{...brief,...change}});
  const tool=useGenerator({kind:brief.kind,settings:brief.settings,change:settings=>update({settings}),
    supports:acceptsText,initial:{aspect:show.aspect,duration:String(scene.seconds)}});
  const prompt=brief.prompt ?? [show.aspect==='9:16'?'A dramatic film scene.':'A hand-painted animation background.',scene.title,scene.action].join(' ');
  const request=tool.request(prompt,{...(tool.model?.sound && {sound:false})});
  return <details className="series-generator">
    <summary>Generate a background with a model</summary>
    <div className="stack">
      <Segments label="Generate background" value={brief.kind} options={[[ 'image','Picture'],['video','Silent clip']]}
        onChange={kind=>update({kind,settings:{}})}/>
      <Field label="Background description"><textarea className="input" rows={4} value={prompt} onChange={event=>update({prompt:event.target.value})}/></Field>
      {tool.controls}
      {tool.ready && request && <Button disabled={!prompt.trim()} onClick={()=>make(request)}>Generate background</Button>}
      <small className="dim">Only the description goes to the model. The background replaces the location for this scene. Render the scene to add the dialogue and prop.</small>
    </div>
  </details>;
}
