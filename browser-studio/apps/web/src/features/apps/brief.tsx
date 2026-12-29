import type {AppData} from '@openhiggsfield/catalog';
import type {Draft} from '../../kit/draft.ts';
import type {Media} from '../../kit/media.ts';

/** A portable, human-readable plan. Uploads, blob URLs and connection credentials stay out. */
export function Brief({app, text, draft, media}:{
  app:AppData; text:string; draft:Draft; media:Record<string,Media|undefined>;
}) {
  const model=draft.model;
  const inputs=app.inputs.filter(i=>['image','video','audio'].includes(i.type)).map(i=>({
    label:i.label,kind:i.type,required:!i.optional,selected:!!media[i.id],
  }));
  const brief={
    app:app.id, output:app.output, prompt:text, inputs,
    model:model?{name:model.name,id:model.id,provider:model.provider}:null,
    settings:model?{aspect:draft.now.aspect,duration:draft.now.duration,resolution:draft.now.resolution,count:draft.settings.count}:null,
  };
  const url='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(brief,null,2));
  return <details className="app-review">
    <summary>Review {app.output} brief</summary>
    <p className="app-instruction">{text}</p>
    {inputs.length>0&&<ul>{inputs.map(i=><li key={i.label}>{i.label} · {i.selected?'Ready':i.required?'Required':'Optional'}</li>)}</ul>}
    <p className="dim">{model?model.name+' · '+model.provider:'Choose a compatible source to run this brief.'}</p>
    <a href={url} download={app.id+'-brief.json'} className="btn">Save brief</a>
    <p className="dim">JSON with instructions and settings. No file contents or account details.</p>
  </details>;
}
