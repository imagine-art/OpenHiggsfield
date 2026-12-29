import { APPS, EFFECTS, MOVES, STUDIOS, STYLES } from '@openhiggsfield/catalog';
import { Badge, LinkButton } from '@openhiggsfield/ui';
import { ArrowRight, Boxes, ChevronLeft, ChevronRight, Cpu, KeyRound, MonitorSmartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Card, STUDIO_ART } from '../../kit/fan.tsx';
import type { PageProps } from '../../features.ts';
import { ContinueWork, DiscoverTools, PromptIdeas } from './discovery.tsx';
import { FirstProject } from './first-project.tsx';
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

const LAUNCH = [
  ['Make a film with two pictures', '#/home?start=film', 'after-hours'],
  ['Camera moves · Night drive', '#/motion?move=tracking', 'night-crossing'],
  ['Animate a portrait', '#/influencer', 'violet-gate'],
  ['Direct a film in Cinema Studio', '#/cinema', 'amber-dunes'],
  ['Bring your product to life', '#/studios/ads', 'studio-arc'],
  ['Storyboard Generator', '#/storyboard', 'ember-tide'],
  ['AI image editing and inpainting', '#/image-editing', 'amber-dunes'],
  ['Motion Design', '#/motion-design', 'studio-arc'],
] as const;
const PORTALS = [
  { id: 'cinema', title: ['Direct it.', 'Shot by shot.'], about: 'Lock the cast, the lens and the light once. Every shot follows.', href: '#/cinema', scene: { world: 'car', mood: 'neon', seed: 0.4 }, move: 'tracking' }, { id: 'motion', title: ['A photo.', 'A real camera.'], about: 'Dolly, orbit and crane through any picture. No key, no upload.', href: '#/motion', scene: { world: 'temple', mood: 'golden', seed: 0.7 }, move: 'dolly-in' },
  { id: 'anime', title: ['Draw it.', 'Let it move.'], about: 'Animated scenes with the same hero from start to end.', href: '#/studios/anime', scene: { world: 'forest', mood: 'violet', seed: 0.3 }, move: 'arc-left' }, { id: 'ads', title: ['One product.', 'Every ad.'], about: 'Turn one product into a whole shot list.', href: '#/studios/ads', scene: { world: 'product', mood: 'lime', seed: 0.5 }, move: 'arc-right' }, { id: 'musical', title: ['Your song', 'on film.'], about: 'Shots for verse, chorus and bridge.', href: '#/studios/musical', scene: { world: 'stage', mood: 'violet', seed: 0.8 }, move: '360-orbit' },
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
  return <section className="launch-wrap" aria-label="Featured tools">
    <div ref={rail} className="launch">{LAUNCH.map(([name,href,file], index) => <a key={name} href={href} className="launch-card">
      <video muted loop playsInline autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches} src={'./reel/'+file+'.mp4'} poster={'./reel/'+file+'.jpg'} />
      {index === 0 && <div className="launch-intro"><h1>Make pictures, videos and sound in your browser.</h1><p>Free and open source</p>
        <span>Try your first project <ArrowRight size={15}/></span></div>}
      <h2>{name}</h2>
    </a>)}</div>
    <button className="rail-prev" type="button" disabled={!edges[0]} aria-label="Previous tool" onClick={() => move(-1)}><ChevronLeft/></button>
    <button className="rail-next" type="button" disabled={!edges[1]} aria-label="Next tool" onClick={() => move(1)}><ChevronRight/></button>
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
      <Featured/>
      {query.get('start') === 'film' && <FirstProject close={() => go('home')}/>}
      {hidden ? <div className="home-setup-links"><a href="#/gpu">Find a model for this computer</a>
        <button type="button" onClick={()=>hide(false)}>Show setup tips</button></div> :
        <div className="home-setup">
        <a className="gpu-banner" href="#/gpu">
        <div><h2 className="display">Find the best model <em>for this computer</em></h2>
          <p>Tell us what you want to make or choose a model yourself.</p></div>
        <span className="btn btn-lime">Get started</span>
      </a>
        <button type="button" aria-label="Hide setup tips" className="hide-setup" onClick={()=>hide(true)}>×</button>
        </div>}
      <section className="model-wall">
        <a className="wall-promo" href="#/sources"><div><span className="machine-tag">Your computer · Browser · Cloud</span><h2 className="display">Find your next model<br/><em>{count} models to explore</em></h2><p>Choose how to generate images and video</p><span className="btn btn-lime">Browse sources</span></div></a>
        {picks.map((m) => <a key={m.provider + m.id} className="wall-tile" href={modelRoute(m)}>
          <MakerMark name={m.maker || m.name} size={36} /><Badge>{m.output}</Badge><span><strong>{m.name}</strong><small>{!isOn(m.provider) ? 'Setup needed' : m.provider === 'browser-image' ? '16 × 16 pixel art' : m.maker || 'Open model'}</small></span>
        </a>)}
      </section>
      <ContinueWork/>
      <section className="home-open">
        <div><h2 className="display">Free and open source</h2>
          <p>The studio costs nothing, and its code is public under the Apache 2.0 license. You only pay when you choose an online model, at the price that service lists.</p></div>
        <div className="row wrap"><LinkButton href="#/rates">Compare rates</LinkButton><a className="btn btn-white" href={REPO} target="_blank" rel="noreferrer">View on GitHub</a></div>
      </section>
      <DiscoverTools/>
      <Rail title="OpenHiggsfield MCP" href="#/mcp"><a className="model-feature" href="#/mcp"><video muted loop playsInline autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches} src="./reel/ember-tide.mp4" poster="./reel/ember-tide.jpg"/><div><h3>Connect your AI assistant</h3><p className="dim">Explore available models and create directly from your chat.</p><span className="btn btn-soft">Set up MCP</span></div></a></Rail>
      {mine.length > 0 && <Rail title="Your latest" href="#/library"><Results list={mine} /></Rail>}
      <Rail title="What will you make?" about="Each studio asks a few questions and hands you a finished shot list." href="#/studios"><div className="grid grid-5 keep-2">{STUDIOS.slice(0, 5).map((s) => <Card key={s.id} href={`#/studios/${s.id}`} name={s.name} about={s.card} art={STUDIO_ART[s.id]!} action="Open" />)}</div></Rail>
      <section className="section banners">{[{ t: ['Move the camera', 'after the photo'], a: 'Works in this browser. Your picture never leaves it.', h: '#/motion', s: { world: 'ocean', mood: 'rose', seed: 0.33 }, m: 'crane-up' }, { t: ['Keep one face', 'through the film'], a: 'Save a person, place or thing once and call it with @.', h: '#/character', s: { world: 'portrait', mood: 'teal', seed: 0.66 }, m: 'arc-left' }].map((b) => <a key={b.h} href={b.h} className="banner"><Art name={b.a} scene={b.s as never} move={b.m} /><div><h2 className="display">{b.t[0]}<br />{b.t[1]}</h2><p>{b.a}</p></div></a>)}</section>
      <Rail title="Camera moves" about="Point at one to see it play." href="#/motion"><div className="grid grid-5">{['dolly-zoom-in', '360-orbit', 'crash-zoom-in', 'crane-over-the-head', 'fpv-drone', 'bullet-time', 'whip-pan', 'snorricam', 'arc-left', 'overhead'].map((id) => { const m = MOVES.find((x) => x.id === id)!; return <Card key={id} href={`#/motion?move=${id}`} name={m.name} move={id} scene={`${id} still`} action="Try" />; })}</div></Rail>
      <PromptIdeas kind="video"/>
      <section className="section portal"><Art key={now.id} name={now.id} scene={now.scene} move={now.move} live seconds={12} /><div className="portal-text"><h2 className="display">{now.title[0]}<br />{now.title[1]}</h2><p>{now.about}</p><LinkButton tone="lime" size="big" href={now.href}>Open the studio</LinkButton></div><div className="portal-tabs" role="tablist" aria-label="Studios">{PORTALS.map((p, i) => <button key={p.id} type="button" role="tab" aria-selected={i === portal} tabIndex={i===portal?0:-1} onKeyDown={event => {
        const offset = document.documentElement.dir==='rtl' ? -1 : 1;
        const next = ({ArrowLeft:i-offset,ArrowRight:i+offset,Home:0,End:PORTALS.length-1} as Record<string,number>)[event.key];
        if(next===undefined) return;
        event.preventDefault();
        const chosen = (next+PORTALS.length)%PORTALS.length;
        setPortal(chosen);
        (event.currentTarget.parentElement?.children[chosen] as HTMLElement)?.focus();
      }} aria-label={p.title.join(' ')} onClick={() => setPortal(i)}><Art name={p.id} scene={p.scene} /></button>)}</div></section>
      <Rail title="Featured effects" about="One picture in, one clip out." href="#/effects"><div className="scroller">{EFFECTS.filter((e) => e.category === 'Trending').slice(0, 14).map((e) => <Card key={e.id} href={`#/effects?use=${e.id}`} name={e.name} about={e.about} className="tall" action="Use" />)}</div></Rail>
      <Rail title="Apps" about={`${APPS.length} small tools that each do one thing.`} href="#/apps"><div className="grid grid-5">{['relight', 'outfit', 'nine-angles', 'product-shot', 'animate', 'headshot', 'figurine', 'talking', 'storyboard-sheet', 'poster'].map((id) => { const a = APPS.find((x) => x.id === id)!; return <Card key={id} href={`#/apps/${id}`} name={a.name} about={a.about} action="Open" />; })}</div></Rail>
      <section className="section panel arena-teaser"><div><h2 className="display">Which one<br />is better?</h2><p className="dim">Send one prompt to two models, vote without seeing the names, and build your own ranking.</p><LinkButton tone="white" href="#/arena">Enter the arena</LinkButton></div><div className="versus"><Art name="Arena left" scene={{ world: 'street', mood: 'neon', seed: 0.2 }} /><b>VS</b><Art name="Arena right" scene={{ world: 'street', mood: 'teal', seed: 0.74 }} /></div></section>
      <PromptIdeas kind="image"/>
      <Rail title="Looks" about={`${STYLES.length} styles for pictures.`} href="#/image"><div className="scroller">{STYLES.slice(8, 24).map((s) => <Card key={s.id} href={`#/image?style=${s.id}`} name={s.name} about={s.category} className="tall" action="Use" />)}</div></Rail>
      <Rail title="How it runs"><div className="grid grid-4">{[[KeyRound, 'With your key', 'ImagineArt, OpenRouter, fal, Replicate or ElevenLabs. Your provider may charge you.', '#/sources'], [Cpu, 'On your graphics card', 'Open models through ComfyUI, with ready workflows. Free and private.', '#/sources'], [MonitorSmartphone, 'In this browser', 'Camera moves, cut-outs, enlarging and editing need nothing at all.', '#/motion'], [Boxes, 'Studio tools', 'Check compatibility for training, video conversion, translation and live scripts.', '#/todo']].map(([Icon, title, text, href]) => { const I = Icon as typeof Cpu; return <a key={title as string} href={href as string} className="panel way"><I size={22} /><h3>{title as string}</h3><p className="dim">{text as string}</p></a>; })}</div></Rail>
    </div>
  );
}
