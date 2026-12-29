import type { ModelSpec } from '@openhiggsfield/contracts';
import { missing, providerById } from '@openhiggsfield/providers';
import { isRunning, stop } from '@openhiggsfield/studio-core';
import { Button, Pick, Segments, toast } from '@openhiggsfield/ui';
import { useState } from 'react';
import { SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { useKept, useLive } from '../../kit/live.ts';
import { MediaDialog } from '../../kit/media-pick.tsx';
import { fromCreation, input, type Media } from '../../kit/media.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { CreationCard, Viewer, useMade } from '../../kit/results.tsx';
import { askForSource, fit, isOn, run } from '../../kit/studio.ts';
import { useDocumentHistory } from '../../kit/use-document-history.ts';
import { modelKey, preview, usage } from '../../kit/usage.ts';
import { adsPromptOf } from '../../vendor/marketing-rosesfield/ads-prompt.ts';
import { barTextInputs, barTextOf, productForm, promptInputsOf } from '../../vendor/marketing-rosesfield/ads-rules.ts';
import { defaultKind, defaultStyle, styleValues, type KindValue, type StyleValue } from '../../vendor/marketing-rosesfield/ads-values.ts';
import { PromptBar } from '../../vendor/marketing-rosesfield/prompt-bar.tsx';
import { AspectPill } from './aspect-pill.tsx';
import { useCampaignMedia } from './campaign-media.ts';
import { ProductDirections } from './product-directions.tsx';
import './photo-studio.css';

const from='marketing/product-photo';
const styleNames:Record<StyleValue,string>={
  studio:'Studio lighting', lifestyle:'Everyday', outdoor:'Daylight',
  'flat-lay':'Overhead', minimal:'Simple', bold:'High contrast',
};
const canEdit=(m:ModelSpec)=>!!(m.promptKey && (m.slots.references?.accept==='image' || m.slots.start?.accept==='image')
  && !m.slots.audio?.required && !m.slots.video?.required && !m.slots.end?.required);

interface Brief { kind:KindValue; style:StyleValue; scene:string; ad:string }
interface Props { file?:Media; photo:(next?:Media)=>void; message:string }

export default function PhotoStudio({file,photo,message}:Props) {
  const [person,portrait]=useCampaignMedia('presenter');
  const [picker,open]=useState<'product'|'presenter'>();
  const [viewer,view]=useState<string>();
  const [brief,write]=useKept<Brief>('campaign.photo-brief',{
    kind:defaultKind,style:defaultStyle,scene:'',
    ad:barTextOf(productForm,{kind:'ad',headline:message}),
  });
  const {kind,style}=brief;
  const history=useDocumentHistory(brief,write);
  function edit(patch:Partial<Brief>,group?:string) {
    const next={...brief,...patch};
    history.record(next,group);
    write(next);
  }
  const draft=useDraft({from,kind:'image',filter:canEdit});
  const {model}=draft;
  const service=model && providerById(model.provider);
  const ready=model && isOn(model.provider);
  const made=useMade(item=>item.kind==='image' && item.from===from);
  const active=made.find(item=>isRunning(item.id) && (item.status==='running' || item.status==='waiting'));
  const [sending,track]=useState<AbortController>();
  useLive(usage);
  const ad=kind==='ad';
  // Keep the raw text while typing so a trailing newline can start the second line.
  const text=ad ? brief.ad : brief.scene;
  const fields=barTextInputs(productForm,kind,text);
  const limit=promptInputsOf(productForm,kind).find(field=>(fields[field.name]?.length ?? 0)>field.maxLength);
  const prompt=adsPromptOf({kind,style,...fields,character:person ? [person.name] : []});
  const references=[file,person].flatMap(item=>item ? [input(item)!] : []);
  const request=draft.request(prompt,{references});
  const problem=!file ? 'Add a product photo to begin.' :
    ad && !fields.headline?.trim() ? 'Enter a headline on the first line.' :
    ad && (fields.line ?? '').includes('\n') ? 'Use up to two lines for your ad.' :
    limit ? 'Shorten the '+(limit.name==='line'?'second line':limit.name)+' to '+limit.maxLength+' characters.' :
    request ? missing(fit(request)) : '';
  const setup=()=>askForSource('Connect an image editing model to style your product photo.',model?.provider);
  async function submit() {
    if (active || sending) return;
    if (!ready || !request) return setup();
    if (problem) return;
    const task=new AbortController();
    track(task);
    try { await run(request,from,{signal:task.signal}); }
    catch { toast('Could not make the picture. Check your connection and browser storage.',{bad:true}); }
    finally { track(undefined); }
  }
  async function usePicture(id:string) {
    try {
      const media=await fromCreation(id);
      if (!media) throw Error();
      photo(media);
      toast('Campaign photo updated. Use your brief to start an ad or choose a template.');
    } catch { toast('This picture could not open. Choose another from your Library.',{bad:true}); }
  }
  return <section className="campaign-photo stack">
    <div className="row wrap between">
      <div>
        <h2>Product photos</h2>
        <p className="dim">Style a product photo or add a headline, then choose a result for your campaign.</p>
      </div>
      <div className="row">
        <Button size="small" disabled={!history.canUndo} onClick={history.undo}>Undo</Button>
        <Button size="small" disabled={!history.canRedo} onClick={history.redo}>Redo</Button>
      </div>
    </div>
    <div className="campaign-photo-layout">
      <div className="panel stack">
        <Segments label="Picture type" value={kind} onChange={kind=>edit({kind})}
          options={[[ 'product-shot','Photo'],['ad','Ad with text']]}/>
        <PromptBar value={text} onValueChange={value=>edit(ad ? {ad:value} : {scene:value},kind)}
          label={ad?'Ad headline and second line':'Photo instructions'}
          placeholder={ad?'Meet your new travel mug':'Set the product on a wooden counter in the morning light.'}
          slots={([
            ['product','Product photo',file],
            ['presenter','Presenter (optional)',person],
          ] as const).map(([id,label,image])=>({
            id,label,items:image ? [{id,src:image.url,alt:label}] : [],
            addLabel:'Choose '+label.toLowerCase(),onAdd:()=>open(id),
          }))}
          removeLabel="Remove photo" onRemoveAttachment={id=>id==='product' ? photo() : portrait()}
          notices={<div className="small dim stack">
            {ad && <span>Use Shift + Enter to add a second line. Check the spelling in the result.</span>}
            {person && <span>Use a portrait you have permission to share.</span>}
            {ready ? <span>{service?.local ? 'Runs locally without a provider fee.' :
              'Your photos and instructions will go to '+service?.name+' after confirmation. '+preview(modelKey(model.provider,model.id),1)}</span>
              : <span>Connect a local model or use your own provider key. You can also make a finished ad without a model.</span>}
            {problem && <span role="status">{problem}</span>}
          </div>}
          leading={<Pick label="Style" value={style} values={styleValues} names={styleNames}
            onChange={next=>edit({style:next as StyleValue})}/>}
          chips={<>
            <ModelChip draft={draft}/>
            {model?.aspect && <AspectPill value={draft.now.aspect} values={model.aspect.values}
              onChange={aspect=>draft.set({aspect})}/>}
            <SettingChips draft={draft} only={['resolution','more']}/>
          </>}
          onSubmit={()=>void submit()} busy={!!ready && !!problem}
          submitLabel={!ready ? 'Set up image model' : ad ? 'Generate ad image' : 'Generate product photo'}
          stop={sending ? {label:'Stop waiting',onStop:()=>sending.abort()} :
            active ? {label:'Stop waiting',onStop:()=>stop(active.id)} : undefined}/>
        <details>
          <summary>Review instructions</summary>
          <p className="small dim">{prompt}</p>
        </details>
      </div>
      <aside className="panel stack">
        {ad ? <>
          <h3>Campaign message</h3>
          <p>{message || 'Add an opening message to the brief above.'}</p>
          <Button tone="line" disabled={!message.trim()} onClick={()=>edit({ad:barTextOf(productForm,{kind,headline:message})})}>
            Use as headline
          </Button>
        </> : <ProductDirections onApply={scene=>edit({scene})}/>}
      </aside>
    </div>
    <MediaDialog open={!!picker} accept="image" onClose={()=>open(undefined)}
      onPick={([media])=>picker==='product' ? photo(media) : portrait(media)}/>
    {made.length>0 && <div className="stack">
      <h3>Photo history</h3>
      <div className="made-grid">{made.map(item=><div key={item.id} className="stack">
        <CreationCard c={item} onOpen={()=>view(item.id)}/>
        {item.status==='done' && item.assetId && <Button onClick={()=>void usePicture(item.id)}>Use in campaign</Button>}
      </div>)}</div>
      <Viewer id={viewer} onClose={()=>view(undefined)}/>
    </div>}
  </section>;
}
