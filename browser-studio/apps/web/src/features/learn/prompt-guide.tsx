import { providerById } from '@openhiggsfield/providers';
import { addCreation, sources } from '@openhiggsfield/studio-core';
import { useEffect, useState } from 'react';
import { useCreativeDraft } from '../../kit/creative-draft.ts';
import { useLive } from '../../kit/live.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { picture, save, type Media } from '../../kit/media.ts';
import { go } from '../../kit/router.ts';
import { askForSource, modelLists, modelsOf } from '../../kit/studio.ts';
import './prompt-guide.css';

const examples = [
  {name:'Product',art:'product-shot',subject:'A matte blue water flask on a sheet of limestone',view:'Tight front view at table height with space on the right',light:'A hard strip of afternoon sun crosses the stone',detail:'Keep the brushed steel cap and its thin cork ring in sharp focus',aspect:'4:5'},
  {name:'Portrait',art:'headshot',subject:'A ceramicist holding a fresh clay bowl in her workshop',view:'Candid waist-up portrait with the wheel in the foreground',light:'Cool indirect light from a north window',detail:'Show the clay on her fingertips and the worn texture of her apron',aspect:'3:4'},
  {name:'Landscape',art:'amber-dunes',subject:'A pair of hikers crossing a ridge of rippled sand',view:'Wide view from above, with the hikers near the bottom edge',light:'Low amber sunlight casts long violet shadows',detail:'Leave the sky empty and make the footprints easy to follow',aspect:'16:9'},
  {name:'Poster',art:'poster',subject:'A screen-printed poster for a lantern walk',view:'One coral lantern in the centre of a square navy sheet',light:'A pale halo of ink around the lantern',detail:'Set the title “NIGHT WALK” below the lantern in cream block letters. Leave the rest blank',aspect:'1:1'},
  {name:'Room',art:'interior',subject:'A small reading nook inside an old railway carriage',view:'Straight-on interior view across the aisle',light:'Rainy window light and a single warm reading lamp',detail:'Keep the geometric blue upholstery and brass fittings visible',aspect:'3:2'},
  {name:'Illustration',art:'comic',subject:'A paper-cut illustration of a fox crossing a footbridge',view:'Side view with layered hills in the distance',light:'Soft light from the upper left reveals the edges of the paper',detail:'Use only moss green, rust and cream with a plain border',aspect:'2:3'},
];
const parts = [
  ['subject','Subject','Name one thing and put it somewhere specific.'],
  ['view','Framing','Describe what the camera can see and where to leave space.'],
  ['light','Light','Choose a direction, a time of day or a colour.'],
  ['detail','Details to keep','Specify a texture, a feature or the exact words in quotation marks.'],
] as const;
type Fields = typeof examples[number];
function compose(fields:Fields){
  return parts.map(([key])=>fields[key].trim()).filter(Boolean).map(text=>/[.?!。！？]$/u.test(text)?text:text+'.').join(' ');
}

export function PromptGuide() {
  const draft=useCreativeDraft('image-prompt',examples[0]!);
  const {fields,file}=draft;
  const prompt=compose(fields);
  const [preview,show]=useState('');
  const [busy,wait]=useState(false);
  const [error,report]=useState('');
  const [copied,remember]=useState('');
  const lists=useLive(modelLists);
  const connected=useLive(sources).openrouter?.on;
  const provider=providerById('openrouter');
  const models=modelsOf('image',lists).filter(m=>m.provider==='openrouter');
  const model=models.find(m=>m.id==='google/gemini-3-pro-image')??models.find(m=>m.id==='google/gemini-3-pro-image-preview');
  const blocked=!fields.subject.trim()?'Describe the subject first.':
    !model?'This model is unavailable. Copy the prompt and choose another image model.':
    file&&!model.slots.references?'This model cannot use the picture. Remove it to continue.':
    model.aspect&&!model.aspect.values.includes(fields.aspect)?'Choose a shape this model supports.':'';
  useEffect(()=>{
    if (!file) {show('');return;}
    const url=URL.createObjectURL(file.blob);
    show(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  useEffect(()=>{report('');remember('');},[fields,file]);
  async function choose(items:Media[]) {
    const first=items[0];
    if (!first)return;
    wait(true);
    try {
      (await picture(first.blob)).close();
      draft.change({},undefined,{blob:first.blob,name:first.name});
    } catch {report('That picture could not be read. Try a PNG or JPEG.');}
    finally {for (const item of items) URL.revokeObjectURL(item.url);wait(false);}
  }
  async function copy() {
    report('');
    try {await navigator.clipboard.writeText(prompt);remember(prompt);}
    catch { report('Copy was blocked. Select the prompt below or download it as text.'); }
  }
  async function review() {
    if (!model||blocked||busy)return;
    wait(true);report('');
    try {
      const ref=file?await addCreation(file.blob,{kind:'image',from:'upload',title:file.name,prompt:'',modelName:file.name}):undefined;
      go('ai/image',{prompt,aspect:fields.aspect,model:model.provider+'/'+model.id,ref:ref?.id});
    } catch {report('The picture could not be added to Library. Check browser storage or remove the reference.');}
    finally {wait(false);}
  }
  return <article className="page prompt-guide">
    <a className="chip" href="#/learn">All lessons</a>
    <header>
      <h1 className="display">Picture prompt guide</h1>
      <p>Choose an example, describe your picture and try the prompt in Image with Nano Banana Pro.</p>
    </header>
    <fieldset className="prompt-builder" disabled={busy||draft.busy}>
      <div className="prompt-examples" aria-label="Starting examples">
        {examples.map(example=><button type="button" key={example.name} aria-pressed={example.name===fields.name}
          onClick={()=>draft.change(example)}><img alt="" src={'./reel/'+example.art+'.jpg'}/><span>{example.name}</span></button>)}
      </div>
      <section className="prompt-fields">
        <h2>Describe your picture</h2>
        {parts.map(([key,name,hint])=><label className="field" key={key}>
          <strong>{name}</strong><small className="dim">{hint}</small>
          <textarea className="input" rows={2} aria-label={name} maxLength={500} value={fields[key]} onChange={e=>draft.change({[key]:e.target.value},key)}/>
        </label>)}
        <div className="row wrap">
          <button className="chip" disabled={!draft.canUndo} onClick={draft.undo}>Undo</button>
          <button className="chip" disabled={!draft.canRedo} onClick={draft.redo}>Redo</button>
          <button className="chip" onClick={()=>void draft.save()}>Save draft</button>
          <button className="chip" onClick={()=>void draft.reopen()}>Reopen draft</button>
        </div>
        {draft.message&&<p role="status">{draft.message}</p>}
        {draft.error&&<p role="alert">{draft.error}</p>}
      </section>
      <section className="prompt-output">
        <h2>Your prompt</h2>
        <p className="prompt-text" dir="auto">{prompt}</p>
        <div className="row wrap">
          <button className="chip" disabled={!prompt} onClick={()=>void copy()}>{copied===prompt&&prompt?'Copied':'Copy prompt'}</button>
          <button className="chip" disabled={!prompt} onClick={()=>save(new Blob([prompt],{type:'text/plain;charset=utf-8'}),'picture-prompt.txt')}>Download text</button>
          <label className="row">Shape <select className="input" value={fields.aspect} onChange={e=>draft.change({aspect:e.target.value})}>
            {(model?.aspect?.values??[fields.aspect]).map(item=><option key={item}>{item}</option>)}
          </select></label>
        </div>
        <div className="row wrap">
          {file&&<img className="prompt-ref" alt={file.name} src={preview||undefined}/>}
          <MediaButton accept="image" label="Add reference picture" onPick={items=>void choose(items)}>{file?'Change reference':'Add reference picture'}</MediaButton>
          {file&&<button className="chip" onClick={()=>draft.change({},undefined,null)}>Remove reference</button>}
        </div>
        <p className="small dim">{file?'Opening Image adds this picture to your local Library. State what to preserve from it in Details to keep.':'A reference picture is optional. For edits, describe what should stay the same.'}</p>
        <p className="small dim">You can edit and download the prompt for free. Generating with Nano Banana Pro uses your OpenRouter key and may cost money. Review it in Image before sending.</p>
        {!connected&&provider&&<button className="chip" onClick={()=>askForSource('Connect OpenRouter to use Nano Banana Pro. No prompt is sent during setup.',provider.id)}>Connect OpenRouter</button>}
        {blocked&&<p className="small dim">{blocked}</p>}
        {error&&<p role="alert">{error}</p>}
        <button className="btn btn-lime" type="button" disabled={Boolean(blocked)} onClick={()=>void review()}>Open in Image</button>
      </section>
    </fieldset>
    <p className="dim">Compare two versions by changing one detail at a time. Check any lettering in the finished picture before sharing it.</p>
  </article>;
}
