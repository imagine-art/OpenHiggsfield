import { fillPrompt, STUDIOS, type StudioData } from '@openhiggsfield/catalog';
import { newProject, newShot, projects } from '@openhiggsfield/studio-core';
import { Badge, Button, Empty, Field, LinkButton, toast } from '@openhiggsfield/ui';
import { ArrowRight, FileText, Sparkles } from 'lucide-react';
import { lazy, useRef, useState, type CSSProperties } from 'react';
import type { PageProps } from '../../features.ts';
import { Card, STUDIO_ART } from '../../kit/fan.tsx';
import { go } from '../../kit/router.ts';
import { Art } from '../../kit/scene.tsx';
import { SeriesShelf } from './series/shelf.tsx';
import { hasEpisodes, rememberTopic } from './episodes/launch.ts';
import { Campaign } from './campaign.tsx';
import './studios.css';
import './series/entry.css';

const GuidedMovie = lazy(() => import('./guided/index.tsx'));
const TransformStudio = lazy(() => import('./series/transform.tsx'));
const Episodes = lazy(() => import('./episodes/index.tsx'));
const ShortVideo = lazy(() => import('./short-video.tsx'));
const AdStudio = lazy(() => import('./ads/index.tsx'));
const ComicStudio = lazy(() => import('./comic/index.tsx'));
const SeriesStudio = lazy(() => import('./series/index.tsx'));

/** One guided studio. The answers fill in a shot list, which opens as an ordinary film project. No model is needed for that. */
function Studio({ studio: s, initialFormat }: { studio: StudioData; initialFormat?: string }) {
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries(s.inputs.map((i) => [i.id, i.initial ?? ''])));
  const [format, setFormat] = useState(s.formats.find(item => item.id === initialFormat)?.id ?? s.formats[0]!.id);
  const f = s.formats.find((x) => x.id === format)!; const beats = f.beats.map((b) => { const action = fillPrompt(b.action, answers); return { ...b, action: action.charAt(0).toUpperCase() + action.slice(1) }; });
  const [building, setBuilding] = useState(false);
  const build = async () => {
    if (building) return;
    if (s.inputs.some(input => !answers[input.id]?.trim())) {
      toast('Fill in each part of your brief first.', { bad:true });
      return;
    }
    setBuilding(true);
    try {
      const shots = beats.map((b) => newShot({ title: b.title, durationSec: b.seconds, framing: b.framing, move: b.move, action: b.action })); const p = newProject({ title: `${f.name}: ${(answers[s.inputs[0]!.id] ?? s.name).slice(0, 40)}`, look: s.look, aspect: s.aspect, shots }); await projects.save(p);
      go(`cinema/${p.id}`);
    } catch {
      toast('The shot list could not be saved. Free up some browser storage and try again.', { bad:true });
    } finally { setBuilding(false); }
  };
  const guided = ['shorts','content-factory','faceless','ads'].includes(s.id);
  async function makeMovie() {
    if (building) return;
    setBuilding(true);
    try {
      const {starter,storeDraft} = await import('./guided/draft.ts');
      const draft = starter(s,format,answers);
      await storeDraft(draft);
      go('studios/'+s.id+'/movie',{draft:draft.id});
    } catch {
      toast('The movie could not be saved. Free up some browser storage and try again.', {bad:true});
    } finally { setBuilding(false); }
  }
  const drama = s.id === 'short-drama' && location.hash.split('?')[0] === '#/short-drama';
  const studio = useRef<HTMLDivElement>(null);
  function focusPlan(selector: string) {
    const control = studio.current?.querySelector<HTMLElement>(selector);
    control?.focus({preventScroll:true});
    control?.scrollIntoView({block:'center'});
  }
  return <div ref={studio} className="studio" style={{ '--accent': s.accent, '--glow': s.glow, '--accent-ink': '#120d12' } as CSSProperties}>
    {drama && <section className="drama-entry">
      <div className="drama-scene"><Art name={s.name} scene={STUDIO_ART[s.id]!} live seconds={14}/></div>
      <h1>Short Drama</h1>
      <p>Plan a vertical episode, shape the cast and cut a first version in your browser.</p>
      <a className="drama-import" aria-label="Import a script" href="#/studios/series/drama?tab=script">
        <FileText size={32}/><strong>Import a script</strong><small>Choose a text or Fountain file in the editor</small>
      </a>
      <div className="drama-links">
        <button type="button" onClick={()=>focusPlan('.format[aria-pressed=true]')}>Choose a format</button>
        <button type="button" onClick={()=>focusPlan('.studio-form input')}>Plan a scene</button>
        <a href="#/studios/series/drama" aria-label="Import script or edit episodes">Edit episodes</a>
      </div>
    </section>}
    {(s.id==='anime'||s.id==='short-drama') && <SeriesShelf vertical={s.id==='short-drama'}/>}
    <section className={drama?'drama-planner':'studio-hero'}>
      {drama ? <div><h2>Build a shot list</h2><p>{s.about}</p></div> : <><div className="studio-back"><Art name={s.name} scene={STUDIO_ART[s.id]!} live seconds={14} /></div><div className="studio-title"><p className="stub-tag">{s.name}</p><h1 className="display">{s.title[0]}<br /><span>{s.title[1]}</span></h1><p>{s.about}</p>
      {hasEpisodes(s.id) && <div className="stack" style={{marginTop:18}}>
        <div className="row wrap">
          <a className="btn btn-white" href={'#/studios/'+s.id+'/narrate'}
            onClick={()=>rememberTopic(s.id,answers.topic??'')}>Make a narrated short</a>
          <LinkButton href={'#/studios/'+s.id+'/highlights'}>Find clips in a long video</LinkButton>
        </div>
        <p>Turn a script or a recording into a series of illustrated videos with timed captions.</p>
        <a className="btn btn-white" style={{justifySelf:'start'}} href={'#/studios/'+s.id+'/episodes'}
          onClick={()=>rememberTopic(s.id,answers.topic??'')}>Edit narrated episodes <ArrowRight size={14}/></a>
      </div>}
      {guided && <div className="guided-links">
        <Button disabled={building} tone="lime" onClick={()=>void makeMovie()}>Edit as a movie <ArrowRight size={14}/></Button>
        <LinkButton href={'#/studios/'+s.id+'/movie?list=yes'}>Saved movies</LinkButton>
        {s.id==='ads' && <LinkButton href="#/url-to-video">Use a product link</LinkButton>}
        <small>Add your clips, voice and captions. Preview and export on this device.</small>
      </div>}
      {s.id==='musical' && <LinkButton href="#/musical-cards">Make a musical card</LinkButton>}
      {(s.id==='anime'||s.id==='short-drama') && <LinkButton href={s.id==='anime'?'#/original-series':'#/studios/series/drama'} tone="lime">Import script or edit episodes <ArrowRight size={14} /></LinkButton>}</div></>}
    <form className="studio-form" onSubmit={(e) => { e.preventDefault(); void build(); }}>{s.inputs.map((i) => i.type === 'choice' ? <div key={i.id} className="field"><span>{i.label}</span><div className="row wrap">{i.options!.map((o) => <button key={o} type="button" className="chip" aria-pressed={answers[i.id] === o} onClick={() => setAnswers({ ...answers, [i.id]: o })}>{o}</button>)}</div></div> : <Field key={i.id} label={i.label}><input className="input" value={answers[i.id]} onChange={(e) => setAnswers({ ...answers, [i.id]: e.target.value })} /></Field>)}<button type="submit" disabled={building} className="generate"><span><Sparkles size={15} />Build the shot list</span></button></form></section>
    <div className="page"><div className="section-head"><div><h2>Pick a format</h2><p>Each one is an order of shots. You can change every shot afterwards.</p></div></div><div className={`grid ${s.formats.length > 2 ? 'grid-3' : 'grid-2'} keep-1`}>{s.formats.map((x) => <button key={x.id} type="button" className="format" aria-pressed={x.id === format} onClick={() => setFormat(x.id)}><Art name={`${s.id} ${x.id}`} about={x.beats[0]!.action} move={x.beats[0]!.move} /><strong>{x.name}</strong><small>{x.about} · {x.beats.length} shots · {x.beats.reduce((n, b) => n + b.seconds, 0)} s</small></button>)}</div>
      <section className="section"><div className="section-head"><h2>{f.name}</h2><Button tone="lime" disabled={building} onClick={() => void build()}>Open as a film <ArrowRight size={14} /></Button></div><div className={`beats ${s.aspect === '16:9' ? '' : 'beats-tall'}`}>{beats.map((b, i) => <article key={b.title + i} className="hover-play"><Art name={`${s.id} ${b.title}`} about={b.action} move={b.move} /><b>{i + 1}</b><h3>{b.title}<small>{b.seconds} s</small></h3><p>{b.action}</p></article>)}</div></section></div></div>;
}
export default function Studios({ path, query }: PageProps) {
  if(path[0]==='genkai'||path[0]==='genjutsu') return <TransformStudio key={path[0]} anime={path[0]==='genkai'}/>;
  if(path[0]&&hasEpisodes(path[0])&&path[1]==='episodes')return <Episodes key={path[0]} studio={path[0]}/>;
  if(path[0]==='comic')return <ComicStudio/>;
  if(path[0]==='series') {
    const script = path[1] === 'script' || (path[1] === 'drama' && query.get('tab') === 'script');
    return <SeriesStudio key={(path[1] ?? 'anime') + (script ? '/script' : '')} vertical={path[1]==='drama'} script={script}/>;
  }
  const kind = path[0];
  if (kind && hasEpisodes(kind) && (path[1]==='narrate' || path[1]==='highlights'))
    return <ShortVideo key={kind} studio={kind} highlights={path[1]==='highlights'} use={query.get('use')}/>;
  if (kind && ['shorts','faceless','content-factory','ads','musical'].includes(kind)
      && (path[1]==='movie' || (kind==='ads' && path[1]==='url') || (kind==='musical' && path[1]==='cards'))) {
    return <GuidedMovie key={path.join('/')+query.toString()} studio={STUDIOS.find(s=>s.id===kind)!} query={query} url={path[1]==='url'}/>;
  }
  if(path[0]==='marketing')return path[1] ? <AdStudio section={path[1]}/> : <Campaign/>;
  const studio = STUDIOS.find((s) => s.id === path[0]); if (path[0]) return studio ? <Studio key={studio.id + '/' + (path[1] ?? '')} studio={studio} initialFormat={studio.id==='faceless' ? path[1] : undefined} /> : <Empty title="No studio with that name" action={<LinkButton href="#/studios">All studios</LinkButton>} />;
  return <div className="page"><div className="center" style={{ padding: '24px 0 36px' }}><h1 className="display page-title">Studios</h1><p>Answer a few questions and get a complete shot list. Then generate the shots with any model.</p></div><a className="studio-lead" href="#/cinema"><Art name="Cinema lead" scene={{ world: 'signal', mood: 'dusk', seed: 0.31 }} live move="crane-up" seconds={14} /><div><Badge>Start here</Badge><h2 className="display">Cinema Studio</h2><p>One cast, one look, any number of shots.</p></div></a>{['Film', 'Business', 'Social'].map((g) => <section key={g} className="section" style={{ marginTop: 40 }}><div className="section-head"><h2>{g}</h2></div><div className="grid grid-3">{STUDIOS.filter((s) => s.group === g).map((s) => <Card key={s.id} href={`#/studios/${s.id}`} name={s.name} about={s.about} art={STUDIO_ART[s.id]!} action="Open" />)}</div></section>)}<section className="section" style={{ marginTop: 40 }}><div className="section-head"><h2>Tools</h2></div><div className="grid grid-3"><Card href="#/musical-cards" name="Musical cards" about="Set a personal greeting to your own song." scene="Garden party" action="Make a card" />
        <Card href="#/url-to-video" name="Product link to video" about="Review a page and turn the details into an ad." scene="Coffee shop" action="Import" />
        <Card href="#/script-to-video" name="Script to video" about="Turn a script into scenes and a movie." scene="Midnight train" action="Import" />
        <Card href="#/genkai" name="Anime video" about="Give your footage an illustrated look." scene="Dawn over painted mountains" action="Style" />
        <Card href="#/genjutsu" name="Video restyle" about="Change the look of a clip." scene="City lights" action="Restyle" />
        <Card href="#/storyboard" name="Storyboard Generator" about="Plan scenes and make a timed animatic." scene="Paper boat floating on water" action="Plan" /><Card href="#/studios/comic" name="Comic Studio" about="Arrange panels, letter the dialogue and publish a chapter." scene="Neon street at dusk" action="Edit" /><Card href="#/motion-design" name="Motion Design" about="Build animated titles, charts and logo reveals." scene="Neon lights in a tunnel" action="Animate" /><Card href="#/editor" name="Editing Room" about="Cut clips together, add sound and titles." scene="Editing room stage" action="Open" /><Card href="#/motion" name="Camera Moves" about="A real camera through a still photo." scene="Drone over peaks" action="Open" /><Card href="#/canvas" name="Canvas" about="Connect models like building blocks." scene="Tunnel wireframe" action="Open" /></div></section></div>;
}
