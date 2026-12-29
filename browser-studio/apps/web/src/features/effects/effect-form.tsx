import type { EffectData } from '@openhiggsfield/catalog';
import type { ModelSpec } from '@openhiggsfield/contracts';
import { missing, providerById } from '@openhiggsfield/providers';
import { Field } from '@openhiggsfield/ui';
import { useState } from 'react';
import { GenerateButton, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { useFormMemory } from '../../kit/form-memory.ts';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { input, save, toMedia } from '../../kit/media.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { Results, useMade } from '../../kit/results.tsx';
import { to } from '../../kit/router.ts';
import { askForSource, isOn } from '../../kit/studio.ts';

const fits = (m:ModelSpec) => Boolean((m.slots.start || m.slots.references) &&
  !m.slots.video?.required && !m.slots.audio?.required && m.promptKey &&
  !(m.slots.start?.required && m.slots.references?.required));

/** Model prompts and the local editor are different tools. A local handoff
 * transfers only the original photo, never a claim to have run a model. */
export function EffectForm({effect,standalone}: {effect:EffectData;standalone?:boolean}) {
  const from='effects/'+effect.id;
  const draft=useDraft({kind:'video',from,filter:fits,initial:{count:1}});
  const {media,answers,setFile,setAnswer,dirty,reset}=useFormMemory(from);
  const [error,report]=useState('');
  const [loading,wait]=useState(false);
  const [sending,submit]=useState(false);
  const made=useMade(c=>c.from===from);
  const {model}=draft;
  const provider=model && providerById(model.provider);
  const photo=media.photo;
  const end=media.end;
  const answer=answers.text??'';
  const extra=answers.extra?.trim();
  const prompt=effect.prompt.replaceAll('{text}',answer.trim()||'…')+(extra?'\n'+extra:'');
  const inputHint=effect.needs.split(';')[0]!;
  const files={
    ...(!photo?{}:model?.slots.start&&!model.slots.references?.required?{start:input(photo)}:{references:[input(photo)!]}),
    ...(end?{end:input(end)}:{})
  };
  const request=draft.request(prompt,files);
  const connected=Boolean(model && isOn(model.provider));
  const required=!photo?'Add your picture first.':effect.asks&&!answer.trim()?'Describe the '+effect.asks.toLowerCase()+'.':'';
  const blocked=required || (request ? missing(request) : '');
  const setup=()=>askForSource(
    provider?'Connect '+provider.name+' to make this clip. Your pictures stay here until you generate.':'Choose a video model that accepts a picture.',
    provider?.id
  );
  const send=async()=>{
    if (sending || loading || required) return;
    if (!connected) {setup();return;}
    if (blocked) return;
    submit(true); report('');
    try { await draft.send(prompt,files); }
    catch {report('The clip could not be made. Check your connection and try again.');}
    finally {submit(false);}
  };
  const example=effect.input==='product'?'product-shot':effect.input==='photo'?'headshot':'amber-dunes';
  const exampleUrl='./reel/'+example+'.jpg';
  const tryExample=async()=>{
    wait(true);report('');
    try {
      const response=await fetch(exampleUrl);
      if (!response.ok)throw Error();
      setFile('photo',toMedia(await response.blob(),'Example '+example+'.jpg'));
    } catch {report('The example could not open. Reload this page or add your own picture.');}
    finally {wait(false);}
  };
  function brief(){
    if (!photo || required)return;
    const {start: _start, references: _refs, end: _end, model: _model, prompt: _prompt, ...settings}=request??{};
    const record={title:effect.name,prompt,asset:photo.name,end:end?.name,model:model?.name,provider:provider?.name,settings};
    save(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}),'effect-brief.json');
  }
  return <div className="effect-form">
    <div className="stack">
      <figure className="effect-source">
        <img src={photo?.url??exampleUrl} alt={photo?.name??'Example input'} />
        <figcaption>{photo?'Starting picture':'Example input'}</figcaption>
      </figure>
      {!photo && <button type="button" disabled={loading} className="chip" onClick={()=>void tryExample()}>{loading?'Opening…':'Use example picture'}</button>}
      {!standalone && <a className="chip" href={to('effects/use',{preset:effect.id})}>Full page</a>}
      <a href={to('effects/use',{from:photo?effect.id:undefined})} className="chip">Edit colour and motion without a model</a>
    </div>
    <div className="stack">
      <p className="dim">{effect.about} This asks a video model to make the scene in one pass.</p>
      <fieldset disabled={loading||sending} className="effect-inputs stack">
        <MediaSlot accept="image" label="Your picture" hint={inputHint} value={photo} onChange={m=>setFile('photo',m)}/>
        {(model?.slots.end||end) && <MediaSlot accept="image" label="Last picture" hint={model?.slots.end?.required?'Required':'Optional'} value={end} onChange={m=>setFile('end',m)}/>}
        {effect.asks && <Field label={effect.asks}><input className="input" value={answer} onChange={e=>setAnswer('text',e.target.value)}/></Field>}
        <Field label="Extra direction (optional)"><textarea className="input" rows={2} placeholder="Keep the camera still" value={answers.extra??''} onChange={e=>setAnswer('extra',e.target.value)}/></Field>
        {dirty&&<div className="row between small"><span className="dim">Kept in this tab</span><button type="button" onClick={()=>{reset();report('');}}>Clear inputs</button></div>}
        {model&&<><ModelChip draft={draft} look="row"/><div className="row wrap"><SettingChips draft={draft}/></div></>}
      </fieldset>
      <div className="row wrap">
        <button type="button" className="chip" disabled={Boolean(required)} onClick={brief}>Save brief</button>
        <details className="small dim"><summary>See the prompt</summary><p className="effect-copy">{prompt}</p></details>
      </div>
      {blocked&&<small className="dim">{blocked}</small>}
      {!connected&&<p className="small dim">{provider?.local?'Set up a local video model first.':'This needs your own provider key. The provider may charge you.'} <button type="button" className="effect-setup" onClick={setup}>Open setup</button></p>}
      {connected&&!provider?.local&&<p className="small dim">{provider?.name} receives your pictures and prompt. Review any charges before sending.</p>}
      {error&&<p role="alert">{error}</p>}
      <GenerateButton draft={draft} blocked={sending||loading?'Please wait':connected?blocked:required} onClick={()=>void send()}>
        {sending?'Making clip…':connected?'Generate clip':'Set up a model'}
      </GenerateButton>
    </div>
    {made.length>0&&<section className="effect-jobs"><h2>Your clips</h2><Results list={made.slice(0,4)}/></section>}
  </div>;
}
