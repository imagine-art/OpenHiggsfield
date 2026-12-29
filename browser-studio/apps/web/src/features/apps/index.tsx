import { APPS, fillPrompt, type AppData } from '@openhiggsfield/catalog';
import type { ModelSpec } from '@openhiggsfield/contracts';
import { Empty, Field, LinkButton, toast } from '@openhiggsfield/ui';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { PageProps } from '../../features.ts';
import { CountStepper, GenerateButton, InputStatus, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { Card } from '../../kit/fan.tsx';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { useFormMemory } from '../../kit/form-memory.ts';
import { fromCreation, type Media } from '../../kit/media.ts';
import { libraryReference } from '../../kit/reference-media.ts';
import { go } from '../../kit/router.ts';
import { askForSource } from '../../kit/studio.ts';
import { fitsApp,appFiles } from './inputs.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { Results, useMade } from '../../kit/results.tsx';
import { Art } from '../../kit/scene.tsx';
import { categories, Directory, directoryLink, groupOf } from './directory.tsx';
import { resolveApp } from './recipes.ts';
import { Brief } from './brief.tsx';
import { ExampleButton } from './example-button.tsx';
import { KeyStudio } from './key-studio.tsx';
import { OpeningCheck } from './opening-check.tsx';
import { coverFor, presentation } from './presentation.ts';
import './apps.css';

export {fitsApp} from './inputs.ts';

function LocalTool({ id, photo }: { id: string; photo?: Media }) {
  const [busy, setBusy] = useState(false);
  if (id === 'character-swap') return <LinkButton href="#/motion/transfer">Transfer motion and animate</LinkButton>;
  const relight = id === 'relight';
  if (!relight && id !== 'expand' && id !== 'expand-image') return null;
  const open = async () => {
    setBusy(true);
    try {
      const use = photo && (await libraryReference(photo, 'apps/' + id)).id;
      if (relight) go('image-editing', { tool: 'relight', use });
      else go('reframe', { use });
    } catch (error) { toast((error as Error).message, { bad: true }); }
    finally { setBusy(false); }
  };
  return <button type="button" className="btn btn-soft" disabled={busy} onClick={() => void open()}>
    {relight ? 'Relight on this device' : 'Extend the edges'}
  </button>;
}

function AppPage({ app, back, portrait }: { app: AppData; back: string; portrait?: string }) {
  const filter = useCallback((m:ModelSpec)=>fitsApp(app,m), [app]);
  const draft = useDraft({ kind:app.output, from:'apps/'+app.id, filter,
    initial:{ ...(app.aspect ? {aspect:app.aspect} : {}), ...(app.seconds ? {duration:app.seconds} : {}) } });
  const { media,answers,setAnswer,setFile,dirty,reset }=useFormMemory('apps/'+app.id+(portrait ? '/'+portrait : ''),
    Object.fromEntries(app.inputs.map(i=>[i.id,i.initial??''])));
  const [linking, preload] = useState(Boolean(portrait && !dirty));
  useEffect(() => {
    if (!portrait || !linking) return;
    let active = true;
    void fromCreation(portrait).then(file => {
      if (active && file?.kind === 'image') setFile('photo', file);
      else {
        if (file) URL.revokeObjectURL(file.url);
        if (active) toast('This portrait is missing. Pick one from Library.', { bad: true });
      }
    }).catch(error => { if (active) toast(error.message, { bad: true }); })
      .finally(() => { if (active) preload(false); });
    return () => { active = false; };
  }, [portrait, linking]);
  const made = useMade(c=>c.from==='apps/'+app.id);
  const instructions=fillPrompt(app.prompt,answers);
  const pictures=useRef<HTMLDivElement>(null);
  if (linking) return <div className="page" role="status">Opening your portrait…</div>;
  const firstFile=app.inputs.find(i=>i.type==='image'||i.type==='video'||i.type==='audio');
  const starting=firstFile&&!Object.values(media).some(Boolean);
  const fileName=firstFile?.type==='video'?'a clip':firstFile?.type==='audio'?'audio':'a picture';
  const send = () => {
    const lack = app.inputs.find((i) => !i.optional && (i.type === 'text' ? !answers[i.id]?.trim() : i.type !== 'choice' && !media[i.id])); if (lack) { toast(`Add this first: ${lack.label.toLowerCase()}.`, { bad: true }); return; }
    if (!draft.model) { askForSource('Choose a model that accepts the files in this app. Your inputs will stay here.'); return; }
    void draft.send(instructions,appFiles(app,draft.model,media));
  };
  const layout=presentation(app);
  const compact=['compact','guide','focus','color'].includes(layout.dock);
  const ready=starting&&layout.settings;
  const early=app.inputs.find(i=>i.type==='text'&&(i.id==='direction'||(layout.settings&&i.id==='caption')));
  const direct=starting&&(layout.direct||layout.dock==='focus'||layout.dock==='retouch');
  const heading=<h1 className="display"><span>{app.name}</span>{layout.title>1&&<small>{layout.scope}</small>}{layout.title===3&&<small>From a picture</small>}</h1>;
  const description=<p className="dim">{app.id==='face-swap'?'Use photographs of people who have agreed to this change. Add the original picture first, then a second face.':app.about}</p>;
  const sizes={
    '--title-lines':layout.title,'--phone-title-lines':layout.mobileTitle,'--intro-lines':layout.detail,
    '--phone-intro-lines':layout.phoneDetail,'--phone-slot':layout.field+'px',
  } as CSSProperties;
  const controls=<>
    {app.inputs.filter(i=>i!==early).map((i) => i.type === 'choice' ? <fieldset key={i.id} className="choices"><legend className="label">{i.label}</legend>{i.options!.map((o) => <button key={o} type="button" className="chip" aria-pressed={answers[i.id] === o} onClick={() => setAnswer(i.id,o)}>{o}</button>)}</fieldset> : i.type === 'text' ? <Field key={i.id} label={i.label}><input className="input" value={answers[i.id]} onChange={(e) => setAnswer(i.id,e.target.value)} /></Field> : null)}
    {dirty && <div className="row between small"><span className="dim">Kept in this tab</span><button type="button" onClick={reset}>Clear inputs</button></div>}
    {draft.model ? <><ModelChip draft={draft} look="row" /><div className="row wrap"><SettingChips draft={draft} only={ready&&draft.model.duration?['aspect','resolution','sound','more']:ready?['duration','resolution','sound','more']:undefined}/>{(!ready||draft.model.duration||draft.model.aspect)&&<CountStepper draft={draft}/>}</div></> : <p className="note">No connected or listed model takes these inputs yet. <a href="#/sources"><u>Open sources</u></a></p>}{!starting&&<InputStatus draft={draft}/>}{!starting&&<GenerateButton draft={draft} onClick={send}>{draft.model?'Generate':'Set up a model'}</GenerateButton>}
    <Brief app={app} text={instructions} draft={draft} media={media}/>
  </>;
  return <div className="page app-page" data-tool={app.id} data-output={app.output} data-start={starting?"yes":"no"}
    data-family={layout.family} data-dock={layout.dock} data-direct={direct?'yes':'no'} data-quick={ready?'yes':'no'} style={sizes}>
    <div className="app-crumb"><a className="app-back" aria-label="All apps" href={back}><ArrowLeft size={15}/>{compact?'Apps':'All apps'}</a>{compact&&heading}</div>
    {app.id==='face-swap'&&<nav className="app-consent" aria-label="Source format"><a aria-current="page" href="#/apps/face-swap">Picture</a><a href="#/apps/video-face">Video</a></nav>}
    {layout.dock==='wide'&&<div className="app-name">{heading}{description}</div>}
    <div className="app-split"><section className="panel stack">
    {layout.illustrated&&<div className="app-category"><a href={directoryLink(app.group,'')}>{app.group}</a><span>{app.output==='video'?'Film':'Image'}</span></div>}
    {layout.dock!=='wide'&&<div className="app-name">{compact?<h2>{app.name}</h2>:heading}{layout.detail>0&&app.id!=='face-swap'&&description}</div>}
    {app.id==='face-swap'&&<div className="app-permission">{description}</div>}
    <LocalTool id={app.id} photo={media.photo} />
    <div ref={pictures} className="app-media">
      {direct&&layout.family==='plushies'&&firstFile&&<ExampleButton onPick={media=>setFile(firstFile.id,media)}/>}
      {app.inputs.filter((i) => i.type === 'image' || i.type === 'video' || i.type === 'audio').map((i) => <MediaSlot key={i.id} accept={i.type as 'image'} className={direct&&i===firstFile?'generate app-begin':''}
      label={direct?<span className="app-file-label">Choose <span>{i.label}</span></span>:i.label} title={i.label} hint={direct?'':i.hint || (i.optional ? 'Optional' : '')} value={media[i.id]} onChange={(m) => setFile(i.id,m)} />)}</div>
    {app.id==='video-background-remover'&&media.video&&<KeyStudio file={media.video.blob} key={media.video.url}/>}
    {app.id==='virality-predictor'&&media.video&&<OpeningCheck file={media.video.blob} key={media.video.url}/>}
    {early&&<label className={'app-note '+early.id}>
      <span>{early.label}</span>
      {early.id==='direction'?<textarea className="input" value={answers[early.id]} onChange={event=>setAnswer(early.id,event.target.value)}/>:
        <input className="input" value={answers[early.id]} onChange={event=>setAnswer(early.id,event.target.value)}/>}
    </label>}
    {ready&&<div className="app-quick"><span>{draft.model?.duration?'Clip length':draft.model?.aspect?'Image shape':'Output count'}</span>
      {draft.model?.duration?<SettingChips draft={draft} only={['duration']}/>:draft.model?.aspect?<SettingChips draft={draft} only={['aspect']}/>:<CountStepper draft={draft}/>}
    </div>}
    {starting&&!direct&&<div className="app-choose">
      {layout.family==='expand-image'&&firstFile&&<ExampleButton onPick={media=>setFile(firstFile.id,media)}/>}
      <button type="button" className="generate app-begin" onClick={()=>pictures.current?.querySelector<HTMLButtonElement>('button.slot-ask')?.click()}>Choose {fileName}</button></div>}
    {!starting&&controls}</section>
    <section className="app-out">{made.length ? <Results list={made} /> : <div className="app-art hover-play"><Art name={app.name} about={app.about} live style={{background:"center / cover url('"+coverFor(app)+"')"}}/><p>Studio illustration · {app.output} brief</p></div>}</section></div>
    {starting&&<section className="app-settings"><h2>Set up your {app.output}</h2>
      <div className="stack">{controls}</div>
    </section>}
    <section className="section"><div className="section-head"><h2>More like this</h2></div><div className="grid grid-5">{APPS.filter((a) => a.group === app.group && a.id !== app.id).slice(0, 5).map((a) => <Card key={a.id} href={`#/apps/${a.id}`} name={a.name} about={a.about} action="Open" />)}</div></section></div>;
}
export default function Apps({ path, query }: PageProps) {
  const search=query.get('q')??'';
  const group=categories.find(g=>g===query.get('group'))??'All';
  const category=path[0]?groupOf(path[0]):group;
  if(category)return <Directory key={category} group={category} initial={search}/>;
  const app=resolveApp(path[0]);
  const portrait = app && ['outfit-swap', 'commercial-faces', 'character-sheet'].includes(app.id)
    ? query.get('portrait') || undefined : undefined;
  return app?<AppPage key={app.id + '/' + (portrait ?? '')} app={app} portrait={portrait} back={directoryLink(group,search)} />:
    <Empty title="No app with that name" action={<LinkButton href="#/apps">All apps</LinkButton>} />;
}
