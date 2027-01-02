import { ClipPreview, previewEvents } from './preview.tsx';
import { APPS, EFFECTS, MOVES, STUDIOS, STYLES } from '@openhiggsfield/catalog';
import { Badge, LinkButton } from '@openhiggsfield/ui';
import { ArrowRight, ArrowUpRight, AudioLines, Boxes, ChevronLeft, ChevronRight, Clapperboard, Cpu, Film, Image, KeyRound, MonitorSmartphone, ScanLine, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { effectCovers, effectPhoto, styleCovers, stylePhoto } from '../../kit/featured-covers.ts';
import { Card, STUDIO_ART } from '../../kit/fan.tsx';
import type { PageProps } from '../../features.ts';
import { ContinueWork, DiscoverTools, PromptIdeas } from './discovery.tsx';
import { Spotlight } from './spotlight.tsx';
import { examples, FirstProject } from './first-project.tsx';
import { go } from '../../kit/router.ts';
import { REPO } from '../../kit/stub.tsx';
import { useKept, useLive } from '../../kit/live.ts';
import { modelRoute } from '../../kit/model-route.ts';
import { makesVideo } from '../../kit/video-create.ts';
import { MakerMark } from '../../kit/model-pick.tsx';

import { Results, useMade } from '../../kit/results.tsx';
import { Art } from '../../kit/scene.tsx';
import { isOn, modelLists, modelsOf } from '../../kit/studio.ts';
import './home.css';

function ToolArt({ cover }: { cover: 'create-image' | 'edit-image' | 'create-audio' | 'effects' }) {
  return <span className="tool-art" data-cover={cover}>
    <img alt="" src={'./reel/home/' + cover + '.avif'} draggable={false} width={960} height={960}/>
  </span>;
}

const CREATE = [
  { name: 'Create image', href: '#/ai/image', icon: Image, art: <ToolArt cover="create-image"/> },
  { name: 'Create video', href: '#/ai/video', icon: Film, art: <ClipPreview id="violet-gate"/> },
  { name: 'Edit image', href: '#/image-editing', icon: ScanLine, free: true, art: <ToolArt cover="edit-image"/> },
  { name: 'Edit video', href: '#/editing-room', icon: Clapperboard, free: true,
    art: <img className="edit-preview" alt="" src="./reel/studio/editing-room.avif"/> },
  { name: 'Create audio', href: '#/audio', icon: AudioLines, art: <ToolArt cover="create-audio"/> },
  { name: 'Effects', href: '#/effects', icon: Sparkles, art: <ToolArt cover="effects"/> },
];

function CreateTools() {
  return <section className="create-tools" aria-label="Start creating">
    <div className="section-head">
      <h2>Start creating</h2>
      <a className="all-tools" href="#/apps">All tools <ArrowRight size={16}/></a>
    </div>
    <div className="tool-gallery">{CREATE.map(({ name, href, icon: Icon, free, art }) =>
      <a href={href} key={href} className="tool-cover" {...previewEvents}>
        {art}
        <span className="tool-icon"><Icon size={19} strokeWidth={1.8}/></span>
        {free && <span className="tool-free" title="Browser editing is free. AI providers may charge separately.">Free</span>}
        <strong>{name}<ArrowUpRight size={17}/></strong>
      </a>
    )}</div>
  </section>;
}

const LAUNCH = [
  { name: 'Make a film with two pictures', href: '#/home?start=film',
    preview: <span className="film-pair">{examples.map(({ url }) => <img key={url} src={url} alt="" loading="lazy"/>)}</span> },
  { name: 'Track a moving subject', href: '#/motion?move=tracking', preview: <ClipPreview id="night-crossing"/> },
  { name: 'Animate a portrait', href: '#/apps/animate', preview: <Art name="Animate" photo="animate"/> },
  { name: 'Direct a film in Cinema Studio', href: '#/cinema', preview: <ClipPreview id="ember-tide"/> },
  { name: 'Bring your product to life', href: '#/studios/ads', preview: <ClipPreview id="studio-arc"/> },
  { name: 'Storyboard Generator', href: '#/storyboard', preview: <Art name="Storyboard" photo="storyboard-sheet"/> },
  { name: 'Edit part of an image', href: '#/image-editing', preview: <Art name="Selective colour" photo="colourise"/> },
  { name: 'Design motion graphics', href: '#/motion-design',
    preview: <span className="motion-type" translate="no" aria-hidden="true">
      <span>Type in</span><span>motion.</span>
    </span> },
];
const PORTALS = [
  { id: 'cinema', title: ['Direct it.', 'Shot by shot.'], about: 'Lock the cast, the lens and the light once. Every shot follows.', href: '#/cinema', photo: '../examples/signal-2' }, { id: 'motion', title: ['A photo.', 'A camera move.'], about: 'Dolly, orbit and crane through any picture. No key, no upload.', href: '#/motion', photo: 'world-tunnel-2' },
  { id: 'anime', title: ['Draw it.', 'Let it move.'], about: 'Animated scenes with the same hero from start to end.', href: '#/studios/anime', photo: STUDIO_ART.anime!.photo }, { id: 'ads', title: ['One product.', 'Every ad.'], about: 'Turn one product into a whole shot list.', href: '#/studios/ads', photo: 'studio-arc' }, { id: 'musical', title: ['Your song', 'on film.'], about: 'Shots for verse, chorus and bridge.', href: '#/studios/musical', photo: 'world-stage' },
] as const;
function Rail({ title, about, href, children }: { title: string; about?: string; href?: string; children: React.ReactNode }) { return <section className="section"><div className="section-head"><div><h2>{title}</h2>{about && <p>{about}</p>}</div>{href && <LinkButton href={href} size="small">View all <ArrowRight size={13} /></LinkButton>}</div>{children}</section>; }

function Featured() {
  const rail = useRef<HTMLDivElement>(null);
  const [edges, set] = useState([false, true]);
  useEffect(() => {
    const track = rail.current!;
    const update = () => set([Math.abs(track.scrollLeft) > 1, Math.abs(track.scrollLeft) + track.clientWidth < track.scrollWidth - 1]);
    const observer = new ResizeObserver(update);
    observer.observe(track);
    track.addEventListener('scroll', update);
    return () => { observer.disconnect(); track.removeEventListener('scroll', update); };
  }, []);
  function move(step: number) {
    const track = rail.current!;
    const distance = track.children[1]!.getBoundingClientRect().left - track.children[0]!.getBoundingClientRect().left;
    track.scrollBy({ left: distance * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  return <section className="section launch-wrap" aria-label="Featured tools">
    <div className="section-head">
      <h2>Featured workflows</h2>
      <div className="launch-arrows">
        <button type="button" disabled={!edges[0]} aria-label="Previous tool" onClick={() => move(-1)}><ChevronLeft size={17}/></button>
        <button type="button" disabled={!edges[1]} aria-label="Next tool" onClick={() => move(1)}><ChevronRight size={17}/></button>
      </div>
    </div>
    <div ref={rail} className="launch">{LAUNCH.map(({name, href, preview}) =>
      <a key={href} href={href} className="launch-card" {...previewEvents}>
        {preview}
        <strong>{name} <ArrowUpRight size={16}/></strong>
      </a>)}</div>
  </section>;
}

export default function Home({ query }: PageProps) {
  const [hidden, hide] = useKept('home.setupHidden', false);
  const lists = useLive(modelLists); const [portal, setPortal] = useState(0); const mine = useMade((c) => c.status === 'done').slice(0, 8); const now = PORTALS[portal]!;
  const picks = [
    ...modelsOf('video', lists).filter(makesVideo).filter((m, i, all) => all.findIndex((x) => x.maker === m.maker) === i).slice(0, 3),
    ...modelsOf('image', lists).filter((m, i, all) => all.findIndex((x) => x.maker === m.maker) === i).slice(0, 3),
  ];
  const count = Object.values(lists).reduce((n, l) => n + l.models.length, 0);
  return (
    <div className="page home">
      <Spotlight/>
      <CreateTools/>
      <ContinueWork/>
      {query.get('start') === 'film' && <FirstProject close={() => go('home')}/>}
      {hidden ? <div className="home-setup-links"><a href="#/gpu">Set up generation</a>
        <button type="button" onClick={()=>hide(false)}>Show setup tips</button></div> :
        <div className="home-setup">
          <a className="gpu-banner" href="#/gpu">
            <Cpu size={22}/>
            <div><h2>Use an API or your own GPU</h2>
              <p>Browser editing is free. For AI generation, compare API prices or run a local model.</p></div>
            <span>Set up <ArrowRight size={15}/></span>
          </a>
          <button type="button" aria-label="Hide setup tips" className="hide-setup" onClick={()=>hide(true)}><X size={18}/></button>
        </div>}
      <Featured/>
      <section className="section model-wall">
        <div className="section-head">
          <h2>Explore models</h2>
          <a className="all-tools wall-promo" href="#/sources">All {count} models <ArrowRight size={16}/></a>
        </div>
        <div className="model-grid">
          {picks.map((m) => <a key={m.provider + m.id} className="wall-tile" href={modelRoute(m)}>
            <MakerMark name={m.maker || m.name} size={36} /><Badge>{m.output}</Badge>
            <span><strong>{m.name}</strong><small>{!isOn(m.provider) ? 'Setup needed' : m.provider === 'browser-image' ? '16 × 16 pixel art' : m.maker || 'Open model'}</small></span>
          </a>)}
        </div>
      </section>
      <DiscoverTools/>
      <Rail title="OpenHiggsfield MCP" href="#/mcp"><a className="model-feature" href="#/mcp" {...previewEvents}>
        <figure className="chat-example">
          <figcaption>Film a pelican on a mint green car at a gas station at night.</figcaption>
          <ClipPreview id="after-hours"/>
        </figure>
        <div><h3>Connect your AI assistant</h3><p className="dim">Explore available models and create directly from your chat.</p><span className="btn btn-soft">Set up MCP</span></div></a></Rail>
      {mine.length > 0 && <Rail title="Your latest" href="#/library"><Results list={mine} /></Rail>}
      <Rail title="What will you make?" about="Each studio asks a few questions and hands you a finished shot list." href="#/studios"><div className="grid grid-5 keep-2">{STUDIOS.slice(0, 5).map((s) => <Card key={s.id} href={`#/studios/${s.id}`} name={s.name} about={s.card} art={STUDIO_ART[s.id]!} action="Open" />)}</div></Rail>
      <section className="section banners">{[{ t: ['Move the camera', 'after the photo'], a: 'Works in this browser. Your picture never leaves it.', h: '#/motion', p: 'world-peaks' }, { t: ['Keep one face', 'through the film'], a: 'Save a person, place or thing once and call it with @.', h: '#/character', p: 'character-sheet' }].map((b) => <a key={b.h} href={b.h} className="banner"><Art name={b.a} photo={b.p} /><div><h2 className="display">{b.t[0]}<br />{b.t[1]}</h2><p>{b.a}</p></div></a>)}</section>
      <Rail title="Camera moves" about="Point at one to see it play." href="#/motion"><div className="grid grid-5">{['dolly-zoom-in', '360-orbit', 'crash-zoom-in', 'crane-over-the-head', 'fpv-drone', 'bullet-time', 'whip-pan', 'snorricam', 'arc-left', 'overhead'].map((id) => { const m = MOVES.find((x) => x.id === id)!; return <Card key={id} href={`#/motion?move=${id}`} name={m.name} move={id} scene={`${id} still`} action="Try" />; })}</div></Rail>
      <PromptIdeas kind="video"/>
      <section className="section portal"><Art key={now.id} name={now.id} photo={now.photo} live seconds={12} /><div className="portal-text"><h2 className="display">{now.title[0]}<br />{now.title[1]}</h2><p>{now.about}</p><LinkButton tone="lime" size="big" href={now.href}>Open the studio</LinkButton></div><div className="portal-tabs" role="tablist" aria-label="Studios">{PORTALS.map((p, i) => <button key={p.id} type="button" role="tab" aria-selected={i === portal} tabIndex={i===portal?0:-1} onKeyDown={event => {
        const offset = document.documentElement.dir==='rtl' ? -1 : 1;
        const next = ({ArrowLeft:i-offset,ArrowRight:i+offset,Home:0,End:PORTALS.length-1} as Record<string,number>)[event.key];
        if(next===undefined) return;
        event.preventDefault();
        const chosen = (next+PORTALS.length)%PORTALS.length;
        setPortal(chosen);
        (event.currentTarget.parentElement?.children[chosen] as HTMLElement)?.focus();
      }} aria-label={p.title.join(' ')} onClick={() => setPortal(i)}><Art name={p.id} photo={p.photo} /></button>)}</div></section>
      <Rail title="Featured effects" about="One picture in, one clip out." href="#/effects"><div className="scroller">{EFFECTS.filter(e => effectCovers.has(e.id)).map((e) => <Card key={e.id} href={`#/effects?use=${e.id}`} name={e.name} about={e.about} photo={effectPhoto(e.id)} className="tall" action="Use" />)}</div></Rail>
      <Rail title="Apps" about={`${APPS.length} small tools that each do one thing.`} href="#/apps"><div className="grid grid-5">{['relight', 'outfit', 'nine-angles', 'product-shot', 'animate', 'headshot', 'figurine', 'talking', 'storyboard-sheet', 'poster'].map((id) => { const a = APPS.find((x) => x.id === id)!; return <Card key={id} href={`#/apps/${id}`} name={a.name} about={a.about} action="Open" />; })}</div></Rail>
      <section className="section panel arena-teaser"><div><h2 className="display">Which one<br />is better?</h2><p className="dim">Send one prompt to two models, vote without seeing the names, and build your own ranking.</p><LinkButton tone="white" href="#/arena">Enter the arena</LinkButton></div><div className="versus"><Art name="Arena left" photo="world-planet" /><b>VS</b><Art name="Arena right" photo="world-planet-2" /></div></section>
      <PromptIdeas kind="image"/>
      <Rail title="Looks" about={`${STYLES.length} styles for pictures.`} href="#/image"><div className="scroller">{STYLES.filter(s => styleCovers.has(s.id)).map((s) => <Card key={s.id} href={`#/image?style=${s.id}`} name={s.name} about={s.category} photo={stylePhoto(s.id)} className="tall" action="Use" />)}</div></Rail>
      <Rail title="How it runs"><div className="grid grid-4">{[[KeyRound, 'With your key', 'ImagineArt, OpenRouter, fal, Replicate or ElevenLabs. Your provider may charge you.', '#/sources'], [Cpu, 'On your graphics card', 'Open models through ComfyUI, with ready workflows. Free and private.', '#/sources'], [MonitorSmartphone, 'In this browser', 'Camera moves, cut-outs, enlarging and editing need nothing at all.', '#/motion'], [Boxes, 'Studio tools', 'Check compatibility for training, video conversion, translation and live scripts.', '#/todo']].map(([Icon, title, text, href]) => { const I = Icon as typeof Cpu; return <a key={title as string} href={href as string} className="panel way"><I size={22} /><h3>{title as string}</h3><p className="dim">{text as string}</p></a>; })}</div></Rail>
      <section className="home-open">
        <div><h2 className="display">Free and open source</h2>
          <p>Edit and export in your browser for free, without an account. The studio uses the Apache 2.0 license. Online providers may charge for generation.</p></div>
        <div className="row wrap"><LinkButton href="#/rates">Compare rates</LinkButton><a className="btn btn-white" href={REPO} target="_blank" rel="noreferrer">View on GitHub</a></div>
      </section>
    </div>
  );
}
