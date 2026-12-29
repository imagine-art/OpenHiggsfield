import type { Look } from '@openhiggsfield/contracts';
import { deleteFilmForever, importBundle, lookWords, newProject, NO_LOOK, projects, projectTrash, removeFilm, restoreFilm } from '@openhiggsfield/studio-core';
import { Button, Dialog, Empty, IconButton, MenuItem, Pop, toast } from '@openhiggsfield/ui';
import { AtSign, ChevronsUpDown, Ellipsis, FolderPlus, Heart, House, KeyRound, PanelLeft, Trash2, Upload, Users } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { AddReferences, CountStepper, ElementButton, GenerateButton, PromptBox, ReferenceStrip, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { openSignal, SIGNAL } from '../../kit/example.ts';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { useKept, useLive } from '../../kit/live.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { Results, useMade } from '../../kit/results.tsx';
import { go } from '../../kit/router.ts';
import { Art } from '../../kit/scene.tsx';
import { Collaboration } from './room.tsx';
import { MOVES, STUDIOS } from '@openhiggsfield/catalog';
import { FilmStills } from './stills.tsx';
import { Board } from './board.tsx';
import { forgetFilmHistory } from './history.ts';
import { LookBar } from './look.tsx';
import { ShotView } from './shot-view.tsx';
import './cinema.css';

async function start(example = false) {
  try {
    const p = example ? await openSignal() : newProject();
    if (!example) await projects.save(p);
    go(`cinema/${p.id}`);
  } catch { toast('The film could not be saved. Free space in this browser and try again.', { bad: true }); }
}
function Sidebar({ current }: { current: string | undefined }) {
  const list = useLive(projects.items); const file = useRef<HTMLInputElement>(null); const [bye, setBye] = useState<string>(); const doomed = list.find((p) => p.id === bye);
  return <aside className="cine-side"><Pop label="Switch studio" className="cine-switch" width={230} face={<><img src="./mark.svg" width={26} height={26} alt="" /><strong className="grow">Cinema Studio</strong><ChevronsUpDown size={14} className="faint" /></>}>{() => <><MenuItem href="#/">Back to OpenHiggsfield</MenuItem>{STUDIOS.map((s) => <MenuItem key={s.id} href={`#/studios/${s.id}`}>{s.name}</MenuItem>)}</>}</Pop>
    <nav aria-label="Cinema Studio"><a href="#/cinema" aria-current={!current ? 'page' : undefined}><House size={16} />Home</a><a href="#/soul-cinema">Film stills</a><a href="#/character"><AtSign size={16} />My elements</a><a href="#/library?show=favourites"><Heart size={16} />My favourites</a><a href="#/community"><Users size={16} />Community</a></nav>
    <div className="cine-projects"><div className="row between"><span className="label">Projects</span><IconButton label="Open a project file" onClick={() => file.current?.click()}><Upload size={14} /></IconButton></div><button type="button" className="cine-new" onClick={() => void start()}><FolderPlus size={16} />New project</button>{list.map((p) => <div key={p.id} className="cine-project"><a href={`#/cinema/${p.id}`} aria-current={current === p.id ? 'page' : undefined} className="cut">{p.title || 'Untitled'}</a><Pop label={`More for ${p.title}`} className="icon-btn" width={170} face={<Ellipsis size={14} />}>{(close) => <MenuItem icon={<Trash2 size={14} />} onClick={() => { close(); setBye(p.id); }}>Delete</MenuItem>}</Pop></div>)}</div>
    <input ref={file} type="file" hidden accept="application/json,.json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then(text => importBundle(text, inspectSharedMedia)).then(p => { go(`cinema/${p.id}`); }).catch((x) => toast((x as Error).message, { bad: true })); }} /><a href="#/sources" className="cine-foot"><KeyRound size={15} />Sources</a>
    <Dialog open={Boolean(doomed)} onClose={() => setBye(undefined)} title="Move this film to Trash?" width={420}>
      <p className="dim">“{doomed?.title}” and its takes will stay in Cinema Trash on this device until you restore or permanently delete the film.</p>
      <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
        <Button onClick={() => setBye(undefined)}>Keep it</Button>
        <Button tone="white" onClick={() => {
          if (!doomed) return;
          void removeFilm(doomed.id).then(() => {
            setBye(undefined);
            if (current === doomed.id) go('cinema');
          }).catch(e => toast(e.message, { bad: true }));
        }}>Move to Trash</Button>
      </div>
    </Dialog></aside>;
}

function FilmTrash() {
  const removed = useLive(projectTrash.items);
  const [id, select] = useState<string>();
  const film = removed.find(f => f.id === id);
  if (!removed.length) return null;
  return <section className="cine-section stack">
    <h2>Cinema Trash</h2>
    {removed.map(f => <div key={f.id} className="row wrap">
      <strong className="grow cut">{f.title}</strong>
      <Button size="small" aria-label={'Restore ' + f.title} onClick={() => {
        void restoreFilm(f.id).then(() => go('cinema/' + f.id)).catch(e => toast(e.message, { bad: true }));
      }}>Restore</Button>
      <Button size="small" aria-label={'Delete ' + f.title + ' forever'} onClick={() => select(f.id)}>Delete forever</Button>
    </div>)}
    <Dialog open={!!film} title="Delete this film forever?" width={420} onClose={() => select(undefined)}>
      <p>Delete “{film?.title}”, all of its takes and files used only by this film. This cannot be undone.</p>
      <div className="row wrap"><Button onClick={() => select(undefined)}>Cancel</Button>
        <Button tone="white" onClick={() => {
          if (film) void deleteFilmForever(film.id).then(() => {
            select(undefined);
            return forgetFilmHistory(film.id).catch(() =>
              toast('Film removed. Clear this site’s storage to remove the remaining undo history.', { bad: true }));
          }).catch(e => toast(e.message, { bad: true }));
        }}>Delete forever</Button></div>
    </Dialog>
  </section>;
}
const POSTERS = [['The Signal', 'signal', 'dusk'], ['Salt Road', 'car', 'golden'], ['Glass Garden', 'forest', 'fog'], ['Night Shift', 'street', 'neon'], ['Low Tide', 'ocean', 'moon'], ['Red Room', 'room', 'crimson'], ['The Quarry', 'temple', 'ember']] as const;
function CinemaHome() {
  const shelf = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = shelf.current;
    if (!row) return;
    const center = () => { row.scrollLeft = (row.scrollWidth - row.clientWidth) / 2; };
    const observer = new ResizeObserver(center);
    center();
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  const [kind, setKind] = useKept<'image' | 'video'>('cinema.kind', 'video'); const image = useDraft({ kind: 'image', from: 'cinema' }); const video = useDraft({ kind: 'video', from: 'cinema', filter: useMemo(() => (m) => !m.slots.video?.required && !m.slots.audio?.required, []) }); const draft = kind === 'image' ? image : video; const [look, setLook] = useKept<Look>('cinema.look', NO_LOOK); const [move, setMove] = useState('static'); const made = useMade((c) => c.from === 'cinema'); const list = useLive(projects.items);
  const send = () => { const p = draft.prompt.trim(); void draft.send(p ? [p, lookWords(look), kind === 'video' && move !== 'static' ? `Camera: ${MOVES.find((m) => m.id === move)?.prompt}` : ''].filter(Boolean).join('\n') : ''); };
  return <div className="cine-home"><div className="posters hover-play" ref={shelf} role="group" aria-label="Film ideas" aria-roledescription="carousel">{POSTERS.map(([name, world, mood], i) => <button key={name} type="button" onClick={() => { if (i === 0) void start(true); else { image.setPrompt(name); video.setPrompt(name); } }} aria-label={i === 0 ? 'Open the example film The Signal' : `Start from ${name}`}>{i === 0 ? <img src={SIGNAL[0]} alt="" /> : <Art name={name} scene={{ world, mood }} />}<span>{name}{i === 0 && <small>Open example</small>}</span></button>)}</div>
    <h1 className="display">What is your film about?</h1>
    <div className="cine-dock"><div className="cine-kind" role="tablist" aria-label="Make"><button type="button" role="tab" aria-selected={kind === 'image'} onClick={() => setKind('image')}>Image</button><button type="button" role="tab" aria-selected={kind === 'video'} onClick={() => setKind('video')}>Video</button></div><div className="dock"><div className="dock-main"><ReferenceStrip draft={draft} /><PromptBox draft={draft} placeholder="Describe one shot. Use @ for your elements" onSend={send} /><div className="row wrap dock-chips"><AddReferences draft={draft} /><ElementButton draft={draft} /><ModelChip draft={draft} /><SettingChips draft={draft} />{draft.model?.provider !== 'launcher-image' && <CountStepper draft={draft} />}</div></div><GenerateButton draft={draft} onClick={send} /></div></div>
    <LookBar value={look} onChange={setLook} move={move} onMove={kind === 'video' ? setMove : undefined} />
    <section className="cine-section"><div className="section-head"><h2>Films</h2><Button size="small" onClick={() => void start()}><FolderPlus size={14} />New project</Button></div><div className="grid grid-4">{list.map((p) => <a key={p.id} className="film" href={`#/cinema/${p.id}`}><span className="film-pic">{p.shots[0] ? <ShotView shot={p.shots[0]} /> : <Art name={p.id} />}</span><strong>{p.title}</strong><small>{p.shots.length} shots</small></a>)}<button type="button" className="film" onClick={() => void start(true)}><span className="film-pic"><img src={SIGNAL[1]} alt="" /></span><strong>The Signal</strong><small>Example, three shots</small></button></div></section>
    <FilmTrash />
    {made.length > 0 && <section className="cine-section"><div className="section-head"><h2>Single shots</h2></div><Results list={made} /></section>}<section className="cine-section"><Collaboration /></section></div>;
}
export default function Cinema({ path }: PageProps) {
  const ready = useLive(projects.ready); const list = useLive(projects.items); const id = path[0]; const project = list.find((p) => p.id === id); const [side, setSide] = useKept('cinema.side', true); useEffect(() => { if (window.innerWidth < 900) setSide(false); }, []);
  if (id === 'stills') return <FilmStills/>;
  return <div className={`cine ${side ? '' : 'cine-closed'}`}>{side && <Sidebar current={id} />}<div className="cine-main"><button type="button" className="icon-btn cine-toggle" aria-label={side ? 'Hide sidebar' : 'Show sidebar'} aria-expanded={side} onClick={() => setSide(!side)}><PanelLeft size={17} /></button>{!id ? <CinemaHome /> : project ? <Board key={project.id} project={project} /> : ready ? <Empty title="That project is not in this browser" action={<Button onClick={() => go('cinema')}>All films</Button>} /> : null}</div></div>;
}
