import type { GenerateRequest, ModelSpec } from '@openhiggsfield/contracts';
import { missing, providerById } from '@openhiggsfield/providers';
import { asset, sources } from '@openhiggsfield/studio-core';
import { Button, Field } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { settle } from '../../../kit/draft.ts';
import { useLive } from '../../../kit/live.ts';
import { ModelDialog } from '../../../kit/model-pick.tsx';
import { askForSource, describe, fit, isOn, modelLists, modelsOf, run } from '../../../kit/studio.ts';
import { modelKey, preview, usage } from '../../../kit/usage.ts';

export interface ModelSettings {
  model?:string;
  choices?:Record<string,string>;
  seed?:string;
}
interface Options {
  kind:'image'|'video';
  settings:ModelSettings;
  change:(value:ModelSettings)=>void;
  supports:(model:ModelSpec)=>boolean;
  initial?:{aspect?:string;duration?:string};
}

const key=(m:ModelSpec)=>m.provider+'/'+m.id;

/** Resolve choices against the current schema. Never substitute a different service for a saved choice. */
export function useGenerator({kind,settings,change,supports,initial}:Options) {
  const lists=useLive(modelLists);
  useLive(sources);
  useLive(usage);
  const [open,show]=useState(false);
  const [error,warn]=useState('');
  const models=modelsOf(kind,lists).filter(m=>m.partial || supports(m));
  const model=settings.model ? models.find(m=>key(m)===settings.model) :
    models.find(m=>!m.partial && isOn(m.provider)) ?? models.find(m=>!m.partial && providerById(m.provider)?.local) ??
      models.find(m=>!m.partial);
  const provider=model && providerById(model.provider);
  const connected=!!model && isOn(model.provider);
  useEffect(()=>{
    if (!connected || !model?.partial) return;
    let here=true;
    void describe(model).catch(()=>{if(here)warn('Could not read this model’s settings. Reconnect it or pick another one.');});
    return ()=>{here=false;};
  },[model,connected]);
  const choices=settings.choices ?? {};
  function request(prompt:string, media:Partial<GenerateRequest>={}):GenerateRequest|undefined {
    if (!model || model.partial) return;
    const {aspect,resolution,duration}=model;
    return fit({model,prompt,
      ...(aspect && {aspect:settle(choices[aspect.key] ?? initial?.aspect ?? '',aspect)}),
      ...(resolution && {resolution:settle(choices[resolution.key] ?? '',resolution)}),
      ...(duration && {duration:settle(choices[duration.key] ?? initial?.duration ?? '',duration)}),
      ...(model.seed && settings.seed && {seed:Number(settings.seed)}),
      extras:Object.fromEntries(model.extras.map(c=>[c.key,settle(choices[c.key] ?? '',c)])),...media});
  }
  const controls=<div className="stack series-model">
    <Button onClick={()=>show(true)}>{model?.name||'Choose a model'}</Button>
    <ModelDialog open={open} onClose={()=>show(false)} draft={{kind,models,model,choose:m=>{
      warn('');
      change({model:key(m)});
    }}}/>
    {error && <p role="alert">{error}</p>}
    {!model && <small>{settings.model?'This choice cannot take these inputs. Choose another model.':'Connect a source offering this kind of model.'}</small>}
    {model?.partial && connected && !error && <small>Reading settings…</small>}
    {model && <div className="row wrap">{[
      {label:'Shape',option:model.aspect,want:initial?.aspect},
      {label:'Size',option:model.resolution,want:''},
      {label:'Length',option:model.duration,want:initial?.duration},
      ...model.extras.map(option=>({label:option.label,option,want:''}))
    ].map(({label,option,want})=>option && <Field key={option.key} label={label}>
      <select className="input" value={settle(choices[option.key] ?? want ?? '',option)}
        onChange={event=>change({...settings,choices:{...choices,[option.key]:event.target.value}})}>
        {option.values.map(value=><option key={value} value={value}>{option.labels?.[value] ?? value}</option>)}
      </select>
    </Field>)}</div>}
    {model?.seed && <details><summary>Advanced</summary>
      <Field label="Seed"><input className="input" inputMode="numeric" placeholder="Random" value={settings.seed ?? ''}
        onChange={event=>change({...settings,seed:event.target.value.replace(/\D/g,'').slice(0,9)})}/></Field>
    </details>}
    {provider && model && <small>{provider.local?model.about:
      'Uses your '+provider.name+' key. The provider receives the files and may charge you. '+preview(modelKey(model.provider,model.id),1)}</small>}
    {(!connected||error) && <Button onClick={()=>askForSource('Connect '+(provider?.name ?? 'a compatible source')+' to use this model.')}>Set up {provider?.name || 'a source'}</Button>}
  </div>;
  return {controls,request,model,ready:connected && !model?.partial && !error};
}

export async function generateMedia(request:GenerateRequest, signal:AbortSignal, onStatus:(message:string)=>void) {
  const problem=missing(request);
  if (problem) throw Error(problem);
  const result=await run(request,'studios',{signal,onStatus});
  signal.throwIfAborted();
  if (!result) return;
  if (result.status!=='done') throw Error(result.error || 'The model could not finish. Check Library before trying again.');
  const blob=await asset(result.assetId);
  if (!blob || result.kind!==request.model.output) throw Error('The result could not be opened. Check Library.');
  return {blob,id:result.id,name:request.model.name+' · '+request.prompt.slice(0,40)};
}
