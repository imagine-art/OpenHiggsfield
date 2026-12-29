import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Button, Field, Range, Segments, toast } from '@openhiggsfield/ui';
import { ArrowDownToLine, BookOpen, CheckSquare, Compass, Crosshair, Dice5, GitFork, Layers, Orbit, Redo2, Shield, Sparkles, Undo2, Waypoints } from 'lucide-react';
import type { PageProps } from '../../features.ts';
import { go, to } from '../../kit/router.ts';
import { save } from '../../kit/media.ts';
import { Artwork } from './artwork.tsx';
import { Brief } from './brief.tsx';
import { Preview } from './preview.tsx';
import { Share, Shared } from './share.tsx';
import { Rooms } from './rooms.tsx';
import { downloadPackage, editable, fromFile, packageDesign } from './package.ts';
import { choices, edit, example, keep, maximumProject, networks, openDraft, remove, saveDraft, start, templates, versions,
  type Mode, type Network, type Project, type Version } from './project.ts';
import './playable.css';

const types = { games: 'Games', apps:'Apps', ads:'Playable ads' } as const;
const icons = {orbit:Orbit,lanes:GitFork,pairs:Layers,guard:Shield,maze:Waypoints,chase:Crosshair,clean:Sparkles,trail:Compass,list:CheckSquare,draw:Dice5,cards:BookOpen};
const page = (mode: Mode) => mode === 'ads' ? 'playable' : 'supercomputer/marketplace/'+mode;
const trouble = () => toast('Check your browser storage and try again. Download an editable copy before leaving.',{bad:true});

function Studio({mode}: {mode:Mode}) {
  const [history, act] = useReducer(edit,example(mode),start);
  const {now:p, before, after} = history;
  const [saved, list] = useState<Version[]>([]);
  const [state, opened] = useState<'reading'|'ready'|'failed'>('reading');
  const [status, note] = useState('');
  const [busy, lock] = useState(false);
  const [sharing, share] = useState(false);
  const [saving, writing] = useState(false);
  const [tab, show] = useState<'edit'|'versions'>('edit');
  const input = useRef<HTMLInputElement>(null);
  const pack = useMemo(()=>packageDesign(p),[p]);
  const patch = (settings: Partial<Project>) => act({...p,...settings});
  useEffect(()=>{
    let current = true;
    Promise.all([openDraft(mode),versions(mode)]).then(([draft, rows])=>{
      if (!current) return;
      act({open:draft});
      list(rows);
      opened('ready');
    }).catch(()=>{ if (current) opened('failed'); });
    return ()=>{ current = false; };
  },[mode]);
  useEffect(()=>{
    if (state!=='ready') return;
    let current = true;
    note('Saving…');
    saveDraft(p).then(()=>{ if (current) note('Saved in this browser'); }).catch(()=>{
      if (current) { note('Draft could not be saved'); trouble(); }
    });
    return ()=>{current=false;};
  },[state,p]);

  async function snapshot() {
    writing(true);
    try { list(await keep(p)); toast('Version saved.'); }
    catch { trouble(); }
    finally { writing(false); }
  }
  function replace(next: Project) {
    act(next);
    show('edit');
  }
  async function load(file: File) {
    try {
      if (file.size>maximumProject) throw Error();
      const next = fromFile(await file.text());
      if (next.mode!==mode) {
        toast('Open this project from '+types[next.mode]+'.',{href:to(page(next.mode)),link:'Go there'});
        return;
      }
      replace(next);
    } catch { toast('Choose a readable Playables project saved with Download project.',{bad:true}); }
  }
  function exportCopy(zip = false) {
    try {
      const file = downloadPackage(p,zip);
      save(file,file.name);
    } catch (error) { toast((error as Error).message,{bad:true}); }
  }

  if (state==='reading') return <p className="page">Opening Playables…</p>;
  if (state==='failed') return <p className="page" role="alert">Could not open the last draft. Allow browser storage and reload this page.</p>;
  return <div className="page play-studio stack">
    <nav aria-label="Interactive tools" className="pills">
      {(Object.keys(types) as Mode[]).map(key=><a key={key} className="pill" aria-current={key===mode?'page':undefined} href={to(page(key))}>{types[key]}</a>)}
    </nav>
    <header className="row wrap between">
      <div>
        <h1>{types[mode]}</h1>
        <p className="dim">{mode==='apps'?'Turn a list into a pocket tool you can send to friends.':mode==='games'?'Build a game to play solo or pass between two players.':'Make a short game that ends with a button for your app.'}</p>
      </div>
      <div className="row wrap">
        <Button disabled={!before.length||busy} onClick={()=>act('undo')}><Undo2 size={15}/> Undo</Button>
        <Button disabled={!after.length||busy} onClick={()=>act('redo')}><Redo2 size={15}/> Redo</Button>
        <Button tone="lime" busy={saving} onClick={snapshot}>Save version</Button>
      </div>
    </header>
    <div className="play-grid">
      <section className="play-panel stack">
        <Segments label="Project" value={tab} onChange={show} look="tabs" options={[['edit','Design'],['versions','My versions ('+saved.length+')']]}/>
        {tab==='edit' ? <fieldset disabled={busy} className="stack">
          <h2>Start from an example</h2>
          <div className="play-examples">
            {choices(mode).map(id=>{
              const Icon = icons[id];
              const [name,title,,color] = templates[id];
              return <button key={id} aria-pressed={p.template===id} title={title} onClick={()=>replace(example(mode,id))}>
                <Icon color={color} size={23}/> {name}
              </button>;
            })}
          </div>
          <Brief project={p} patch={patch}/>
          <Field label="Title"><input className="input" value={p.title} maxLength={48} onChange={e=>patch({title:e.target.value})}/></Field>
          <Field label="Instructions"><input className="input" value={p.line} maxLength={120} onChange={e=>patch({line:e.target.value})}/></Field>
          {mode==='apps' ? <Field label={p.template==='cards'?'One question | answer per line':'One item per line'}>
            <textarea className="input" value={p.items} rows={5} maxLength={900} onChange={e=>patch({items:e.target.value})}/>
          </Field> : <>
            <Range label="Time" value={p.seconds} min={10} max={60} show={p.seconds+' s'} onChange={seconds=>patch({seconds})}/>
            <Range label="Difficulty" value={p.difficulty} min={1} max={4} onChange={difficulty=>patch({difficulty})}/>
            {mode==='games' && <Segments label="Players" value={String(p.players)} onChange={n=>patch({players:n==='1'?1:2})} options={[['1','Solo'],['2','Pass and play']]}/>}
          </>}
          <div className="row wrap">
            <Segments label="Look" value={p.style} onChange={style=>patch({style})} options={[['glow','Glow'],['print','Print'],['blocks','Blocks']]}/>
            <input type="color" aria-label="Accent" value={p.color} onChange={e=>patch({color:e.target.value})}/>
          </div>
          <Artwork project={p} patch={patch}/>
        </fieldset> : <>
          <p className="dim small">Open a saved version to edit it. Undo returns to your current draft.</p>
          {!saved.length && <p>Use Save version to keep a copy here.</p>}
          {saved.map(row=><div key={row.id} className="row play-version">
            <div className="grow"><strong>{row.project.title || 'Untitled'}</strong><p className="small dim">{new Date(row.time).toLocaleString()}</p></div>
            <Button disabled={busy} onClick={()=>replace(row.project)}>Open</Button>
            <Button tone="plain" onClick={async()=>{
              if (!window.confirm('Delete this saved version? Your draft stays open.')) return;
              try { list(await remove(mode,row.id)); } catch { trouble(); }
            }}>Delete</Button>
          </div>)}
        </>}
        <div className="row wrap">
          <Button size="small" onClick={()=>save(editable(p),'playable.json')}>Download project</Button>
          <Button disabled={busy} size="small" onClick={()=>input.current?.click()}>Open project</Button>
          <input aria-label="Project file" ref={input} hidden type="file" accept=".json,application/json" onChange={e=>{
            const file=e.target.files?.[0]; e.target.value=''; if (file) void load(file);
          }}/>
        </div>
        <p className="small dim" role="status">{status} · Editable projects include private requests.</p>
      </section>
      {mode==='apps' && pack.error ? <p className="play-screen dim">{pack.error}</p> : <Preview project={p} lock={lock}/>}
      <section className="play-panel stack">
        <h2>Export and share</h2>
        {mode==='ads' && <fieldset disabled={busy} className="stack">
          <Field label="Send to"><select className="input" value={p.network} onChange={e=>patch({network:e.target.value as Network})}>
            {Object.entries(networks).map(([key,network])=><option key={key} value={key}>{network.name}</option>)}
          </select></Field>
          <Field label="End button"><input className="input" value={p.action} maxLength={36} onChange={e=>patch({action:e.target.value})}/></Field>
          {p.network==='meta' ? <p className="dim small">Choose the app in Meta Ads Manager. The end button uses its app destination.</p> :
            <Field label="Destination"><input type="url" className="input" placeholder="https://" maxLength={1500} value={p.destination} onChange={e=>patch({destination:e.target.value})}/></Field>}
          {p.network!=='web' && <p className="dim small">The end button needs a compatible ad host. Check it in your network’s preview before publishing.</p>}
        </fieldset>}
        <div className="play-size">
          <strong>{(pack.bytes/1000).toFixed(1)} KB</strong> {pack.limit>0 && <> / under {pack.limit/1e6} MB</>}
          <p className="small dim">One page with pictures included</p>
        </div>
        {pack.error ? <p role="alert">{pack.error}</p> : <p className="small dim">Fields and file size checked. Your private request is excluded.</p>}
        <Button disabled={!!pack.error} onClick={()=>exportCopy()}><ArrowDownToLine size={16}/> Download page</Button>
        {p.network==='web' && <Button disabled={!!pack.error} onClick={()=>exportCopy(true)}>Download website ZIP</Button>}
        <Button disabled={!!pack.error} onClick={()=>share(true)}>Share…</Button>
        {mode==='games' && <Rooms project={p} disabled={busy}/>}
      </section>
    </div>
    {sharing && !pack.error && <Share project={p} close={()=>share(false)}/>}
  </div>;
}

export default function Playable({path,query}:PageProps) {
  const mode = path[0]==='apps'||path[0]==='games'?path[0]:'ads';
  if (path[0]==='shared') return <Shared copy={query.get('copy')??''} edit={async p=>{
    try {
      const old = await openDraft(p.mode);
      await keep(old);
      await saveDraft(p);
      go(page(p.mode));
    } catch { trouble(); }
  }}/>;
  return <Studio key={mode} mode={mode}/>;
}
