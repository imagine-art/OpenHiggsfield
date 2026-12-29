import { STUDIOS, fillPrompt } from '@openhiggsfield/catalog';
import { newProject, newShot, projects } from '@openhiggsfield/studio-core';
import { Badge, Button, Empty, LinkButton, SearchBox, toast } from '@openhiggsfield/ui';
import { ArrowUpRight, ChevronLeft, Film, Plus } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { openSignal, SIGNAL } from '../../kit/example.ts';
import { FILMS } from '../../kit/films.ts';
import { useAsset, useKept } from '../../kit/live.ts';
import { go } from '../../kit/router.ts';
import { Art } from '../../kit/scene.tsx';
import { useWork, type Work } from '../../kit/work.ts';
import { useMade, Results } from '../../kit/results.tsx';
import { STUDIO_HANDLE, creditOf } from './credit.ts';
import { CreatorStrip, ExampleDetail } from './directory.tsx';
import { ShotGallery } from './explore.tsx';
import { Cloud } from './cloud.tsx';
import { Hosted } from './feed.tsx';
import { Share } from './share.tsx';
import { Showcase } from './showcase.tsx';
import './community.css';

const PEOPLE = [['asjad3', 'Storyboard, breakdown, camera words, characters, animatic, takes, prompts, continuity, ImagineArt and project files', 'https://github.com/asjad3'], ['AtomNetw0rk', 'Acting cues and camera coverage', 'https://github.com/AtomNetw0rk'], ['Chuck Crawley (massless)', 'Moving a camera through a photo, picture effects, cut-outs', 'https://github.com/ChuckGPTX/massless'], ['anthonyfuar (freefield)', 'Camera move, effect and style data', 'https://github.com/anthonyfuar/freefield'], ['neuregex (freefield)', 'ComfyUI workflows', 'https://github.com/neuregex/freefield'], ['dougliell (Cheapsfield)', 'ComfyUI workflows for editing and video', 'https://github.com/dougliell/Cheapsfield']] as const;
const EXAMPLES = STUDIOS.flatMap((s) => s.formats.slice(0, 1).map((f) => ({ s, f })));
const TABS = [['', 'Community'], ['projects', 'Projects'], ['contests', 'Contests'], ['creators', 'Creators'], ['examples', 'Example films'], ['generations', 'Shots'], ['saved', 'Saved'], ['cloud', 'My cloud']] as const;

function WorkCard({ item }: { item: Work }) {
  const cover = useAsset(item.cover);
  const credit = item.kind === 'Film' && creditOf(projects.find(decodeURIComponent(item.href.slice('#/cinema/'.length)))?.extras.communityCredit);
  return <a className="card com-work" href={item.href}>
    <span className="card-art">{cover ? item.video ? <video muted preload="metadata" src={cover}/> : <img src={cover} alt=""/> : <Film size={28}/>}</span>
    <strong>{item.name}</strong><small>{item.kind} · {item.about}</small>{credit && <small>From {credit}</small>}
  </a>;
}

function Creators({ find, more }: { find: string; more: boolean }) {
  const people = PEOPLE.filter(([name, work]) => (name + ' ' + work).toLowerCase().includes(find));
  return <section className="section">
    <div className="section-head"><div><h2>Meet the builders</h2><p>The people and open-source projects that make this studio work</p></div>
      {more && <LinkButton href="#/community/creators" size="small">Explore creators</LinkButton>}
    </div>
    <div className="com-people">{people.map(([name, work, url]) => <a key={name} href={url} target="_blank" rel="noreferrer" title={work}>
      <span>{name.slice(0, 2)}</span><strong>{name.split(' (')[0]} <ArrowUpRight size={13}/></strong>
      {!more && <p className="small dim">{work}</p>}
    </a>)}</div>
    {!people.length && <Empty title="No matching creators"/>}
    {!more && <div className="section row wrap"><LinkButton href="https://discord.gg/ETFn9MzWvG">Join the Discord</LinkButton><LinkButton href="https://github.com/imagine-art/OpenHiggsfield">Project on GitHub</LinkButton></div>}
  </section>;
}

export default function Community({ path, query }: PageProps) {
  const tab = path[0] || '';
  const navigation = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const active = navigation.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [tab]);
  const [search, setSearch] = useState(query.get('q') || '');
  const [saved, change] = useKept<string[]>('films.saved', []);
  const [busy, saving] = useState(false);
  const find = search.trim().toLowerCase();
  const match = (...terms: string[]) => terms.join(' ').toLowerCase().includes(find);
  const films = FILMS.filter(f => (tab !== 'saved' || saved.includes(f.id)) && match(f.title, f.description, f.look, ...f.shots));
  const work = useWork().filter(item => match(item.name, item.kind, item.about));
  const made = useMade(c => c.status === 'done' && c.kind !== 'audio' && match(c.prompt, c.modelName));
  const examples = EXAMPLES.filter(({ s, f }) => match(s.name, f.name));
  const incoming = query.get('remix');
  const sharing = incoming !== null || (tab === 'projects' && ['links', 'invite', 'edit'].some(name => query.has(name)));
  const showcase = !tab || tab === 'examples' || tab === 'originals' || tab === 'saved';
  const toggle = (id: string) => change(list => list.includes(id) ? list.filter(f => f !== id) : [...list, id]);
  const detail = (tab === 'creators' || tab === 'projects' || tab === 'generations') && !!path[1];
  const studio = tab === 'creators' && path[1] === '@' + STUDIO_HANDLE;
  const example = FILMS.find(f => f.id === (tab === 'projects' ? path[1] : studio && path[2] === 'projects' ? path[3] : undefined));
  const shots = films.flatMap(f => f.shots.flatMap((action, index) => match(f.title, f.look, action) ? [{ f, action, index }] : []));
  async function start(example?: typeof EXAMPLES[number]) {
    saving(true);
    try {
      const project = newProject();
      if (example) {
        const { s, f } = example;
        const answers = Object.fromEntries(s.inputs.map(i => [i.id, i.initial ?? '']));
        project.title = s.name + ' · ' + f.name;
        project.look = s.look;
        project.aspect = s.aspect;
        project.shots = f.beats.map(b => newShot({ title: b.title, durationSec: b.seconds, framing: b.framing, move: b.move, action: fillPrompt(b.action, answers) }));
      }
      await projects.save(project);
      go('cinema/' + project.id);
    } catch (e) { toast((e as Error).message, { bad: true }); }
    finally { saving(false); }
  }
  return <div className="com-page">
    <h1 className="only-read">Community</h1>
    <header className="com-bar">
      <a href="#/" className="com-home" aria-label="Studio home"><ChevronLeft size={15}/><img src="./mark.svg" width={28} height={28} alt=""/></a>
      <nav ref={navigation} aria-label="Community">{TABS.map(([id, name]) =>
        <a key={id} href={'#/community' + (id ? '/' + id : '')} aria-current={tab === id ? 'page' : undefined}>{name}</a>)}</nav>
      {!detail && tab !== 'cloud' && <SearchBox label="Search community" value={search} onChange={setSearch}/>}
      <Button tone="white" size="small" busy={busy} onClick={() => void start()}><Plus size={15}/>New project</Button>
    </header>
    <div className="page">
      {tab === 'cloud' ? <Cloud/> : detail ? example ? <ExampleDetail key={example.id} film={example} saved={saved.includes(example.id)} toggle={toggle}/>
        : studio && path.length === 2 ? <CreatorStrip films={FILMS} profile/>
        : <Hosted path={path} find=""/> : <>
      {sharing && <Share key={incoming} incoming={incoming} editId={query.get('edit')}/>}
      {showcase && <Showcase films={films} saved={saved} toggle={toggle}/>}
      {tab !== 'examples' && tab !== 'originals' && <Hosted path={path} find={find}/>}
      {!sharing && tab === 'projects' && <Share incoming={null}/>}
      {(tab === 'creators' || tab === 'projects') && films.length > 0 && <CreatorStrip films={films}/>}
      {(!tab || tab === 'creators') && <Creators find={find} more={!tab}/>}
      {(!tab || tab === 'projects') && <>
        <section className="section">
          <div className="section-head"><div><h2>My projects</h2><p>Films, edits and canvases saved in this browser</p></div>
            {!tab && <LinkButton size="small" href="#/community/projects">Share or import</LinkButton>}</div>
          {work.length ? <div className="grid grid-4">{work.slice(0, tab ? undefined : 4).map(item => <WorkCard key={item.href} item={item}/>)}</div> :
            <p className="dim">{find ? 'No matching local projects.' : 'Create a project or remix a film to see it here.'}</p>}
        </section>
        {match('The Signal', 'engineer radio') && <button type="button" className="com-lead" onClick={() => void openSignal().then(p => go('cinema/' + p.id)).catch(e => toast(e.message, { bad: true }))}>
          <span className="com-strip">{SIGNAL.map(s => <img key={s} src={s} alt=""/>)}</span>
          <span className="com-text"><Badge>Example film</Badge><strong className="display">The Signal</strong><span>Three shots, one engineer, one radio. Open it and change anything.</span></span>
        </button>}
        {!!examples.length && <section className="section"><div className="section-head"><div><h2>Example shot lists</h2><p>Remix a storyboard in Cinema Studio. The pictures are drawn stand-ins.</p></div></div>
          <div className="grid grid-3">{examples.map(x => <button key={x.s.id} type="button" className="card" disabled={busy} onClick={() => void start(x)}>
            <span className="card-art"><Art name={x.s.id + ' ' + x.f.id} about={x.f.beats[0]!.action} move={x.f.beats[0]!.move}/><span className="btn btn-lime btn-small try">Open</span></span>
            <strong>{x.f.name}</strong><small>{x.s.name} · {x.f.beats.length} shots</small>
          </button>)}</div>
        </section>}
      </>}
      {tab === 'generations' && <>
        {made.length > 0 && <section><div className="section-head"><h2>My shots · private to this browser</h2></div><Results list={made}/></section>}
        {shots.length ? <ShotGallery shots={shots}/> : <Empty title="No matching shot ideas"/>}
      </>}
      {!tab && incoming === null && <div className="section"><Share incoming={null}/></div>}
      </>}
    </div>
  </div>;
}
