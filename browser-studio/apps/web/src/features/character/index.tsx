import type { Board, Element } from '@openhiggsfield/contracts';
import { boards, elements, keep } from '@openhiggsfield/studio-core';
import { Badge, Button, Dialog, Field, LinkButton, SearchBox, Segments, toast } from '@openhiggsfield/ui';
import { Download, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import { useState } from 'react';
import type { PageProps } from '../../features.ts';
import { Fan } from '../../kit/fan.tsx';
import { useLive } from '../../kit/live.ts';
import { PhotoTool } from '../../kit/looks/photo-tools.tsx';
import { reorder, SheetButton, storePictures } from '../../kit/looks/sheet.tsx';
import { MediaButton } from '../../kit/media-pick.tsx';
import type { Media } from '../../kit/media.ts';
import { handle, nameTaken } from '../../kit/mentions.ts';
import { Pic, reportReference, snapshot, VersionMenu, type Book } from '../../kit/reference-book.tsx';
import { useReferenceHistory } from '../../kit/reference-history.tsx';
import { go, to } from '../../kit/router.ts';
import { blank, exportCast, saveVersion, type Cast } from './cast.ts';
import { Reviews } from './reviews.tsx';
import { Shots } from './shots.tsx';
import './character.css';

const KINDS = { character: ['Person', User], location: ['Place', MapPin], prop: ['Thing', Package] } as const;

function Editor({ first, onClose }: { first: Book<Cast>; onClose: () => void }) {
  const { value:e, set, controls } = useReferenceHistory(snapshot<Cast>(first));
  const [busy, wait] = useState(false);
  const [approved, approve] = useState('');
  const [error, tell] = useState('');
  const people = useLive(elements.items);
  const looks = useLive(boards.items);
  const pinned = looks.find(b => b.id === e.board?.id);
  const exists = people.some(p => p.id === e.id);
  const pictures = [...e.imageIds, ...e.sheets ?? []];
  const originals = new Set([...first.imageIds,...first.sheets ?? []]);
  const consent = e.kind === 'character' && (!exists || first.kind !== e.kind || pictures.some(id => !originals.has(id)))
    ? pictures.sort().join() : '';
  const permission = !consent || consent === approved;

  async function act(fn: () => Promise<void>) {
    wait(true); tell('');
    try { await fn(); } catch (error) { tell((error as Error).message); }
    finally { wait(false); }
  }

  async function save(copy = false) {
    const name = e.name.trim();
    if (!permission) return;
    if (!name) throw Error('Give it a name first.');
    if (nameTaken(name,people,copy ? undefined : e.id)) throw Error('That name belongs to another element or its earlier version.');
    const entry = copy ? saveVersion(undefined, { ...e, id:blank().id, createdAt:Date.now(), aliases:[] }) :
      saveVersion(exists ? first : undefined, e);
    await elements.save(entry);
    toast('Saved. Write @' + handle(name) + ' in your prompt.');
    onClose();
  }

  async function add(files: Media[], field: 'imageIds'|'sheets') {
    const previous = e[field] ?? [];
    const ids = await storePictures(files, previous, field === 'imageIds' ? 80 : Infinity);
    if (ids.length === previous.length) throw Error('This picture is already here. Choose a different view.');
    set(now => ({ ...now, [field]:ids }));
  }

  return <fieldset disabled={busy} className="stack cast-editor el-form">
    <div className="row between wrap">{controls}<VersionMenu versions={first.versions ?? []} read={set}/></div>
    <Segments label="What is it" value={e.kind} options={Object.entries(KINDS).map(([id, [n]]) => [id as Element['kind'], n] as const)} onChange={kind => set({ ...e, kind, wardrobe:kind === 'character' ? e.wardrobe : '' })} />
    <div className="el-pics">{e.imageIds.map((id,i) => <figure key={id}><Pic id={id} alt={'Reference ' + (i+1)} dimensions/>
      <button type="button" aria-label="Remove picture" onClick={() => set({ ...e, imageIds:e.imageIds.filter(x => x !== id) })}><Trash2 size={13} /></button>
      {i ? <button type="button" aria-label={'Use picture ' + (i+1) + ' first'} onClick={() => set({ ...e, imageIds:reorder(e.imageIds,i,0) })}>Use first</button> : <b>First</b>}
    </figure>)}{e.imageIds.length < 80 && <MediaButton accept="image" many label="Add pictures" className="el-add" onPick={files => void act(() => add(files,'imageIds'))}>
      <Plus size={20} /><small>Add pictures</small></MediaButton>}</div>
    <p className="faint small">Add up to 80 pictures. Prompts use the first pictures, up to three when the model accepts them. Small pictures may lose detail.</p>
    <Field label="Name"><input className="input" value={e.name} onChange={x => set({ ...e, name:x.target.value }, 'name')} placeholder="Nora" /></Field>
    <Field label="What should stay the same"><textarea className="input" value={e.about} onChange={x => set({ ...e, about:x.target.value },'about')} placeholder={e.kind === 'character' ? 'Short grey hair, small scar over the left eyebrow' : e.kind === 'location' ? 'Tiny ferry terminal, green tiles, one bench' : 'Dented brass lighter with a bird on it'} /></Field>
    {e.kind === 'character' && <Field label="Usual clothes"><input className="input" value={e.wardrobe} onChange={x => set({ ...e, wardrobe:x.target.value },'wardrobe')} placeholder="Dark blue raincoat" /></Field>}
    <Field label="Moodboard for new shots"><select className="input" value={e.board?.id ?? ''} onChange={x => {
      const pick = looks.find(b => b.id === x.target.value);
      set({ ...e, board:pick && snapshot<Board>(pick) });
    }}>
      <option value="">No moodboard</option>
      {e.board && !pinned && <option value={e.board.id}>{e.board.name} · saved copy</option>}
      {looks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select></Field>
    {e.board && <div className="stack">
      <p className="dim small">Pinned look · {e.board.name}. New shots use its notes and colours.</p>
      <div className="cast-colours">{e.board.palette.map(colour => <span key={colour} style={{ background:colour }}/>)}</div>
      {pinned && <div className="row wrap">
        <LinkButton size="small" href={to('moodboard/' + pinned.id)}>View board</LinkButton>
        {JSON.stringify(snapshot<Board>(pinned)) !== JSON.stringify(e.board) &&
          <Button size="small" onClick={() => set({ ...e, board:snapshot<Board>(pinned) })}>Use latest look</Button>}
      </div>}
    </div>}
    <h3>Reference sheets</h3>
    <div className="cast-candidates">{e.sheets?.map(id => <button type="button" key={id} onClick={() => set({ ...e, sheets:e.sheets?.filter(x => x !== id) })}>
      <Pic id={id} alt="Saved sheet"/>Remove sheet</button>)}</div>
    <MediaButton label="Add a sheet" accept="image" onPick={files => void act(() => add(files,'sheets'))}>Add a sheet</MediaButton>
    {(e.imageIds.length > 0 || !!e.reviews?.length) && <Reviews cast={e} update={set}/>}
    {consent && <label className="small"><input type="checkbox" checked={permission} onChange={x => approve(x.target.checked ? consent : '')}/> I have permission to use these pictures.</label>}
    {error && <p role="alert" className="bad-text">{error}</p>}
    <div className="row wrap">
      <Button tone="lime" busy={busy} disabled={!permission} onClick={() => void act(save)}>Save</Button>
      {exists && e.name.trim() !== first.name && <Button size="small" disabled={!permission} onClick={() => void act(() => save(true))}>Save a copy</Button>}
      <SheetButton disabled={!permission} sheet={{ name:e.name, details:[KINDS[e.kind][0],e.about,e.wardrobe].filter(Boolean).join('\n'),
        imageIds:e.imageIds, settings:{ kind:e.kind, wardrobe:e.wardrobe, about:e.about } }}/>
      <Button disabled={!permission} onClick={() => void act(() => exportCast({ ...e, versions:first.versions }))}><Download size={14}/>Export all versions</Button>
      {exists && <Button tone="plain" onClick={() => {
        if (confirm('Delete this element and its versions? Its Library files will stay.')) void act(async () => { await elements.remove(e.id); onClose(); });
      }}>Delete</Button>}
    </div>
  </fieldset>;
}

export default function Character({ path }: PageProps) {
  const list = useLive(elements.items);
  const [fresh, start] = useState<Cast>();
  const [kind, setKind] = useState<'all' | Element['kind']>('all');
  const [search, filter] = useState('');
  const [busy, wait] = useState(false);
  const show = list.filter(e => (kind === 'all' || e.kind === kind) &&
    [e.name,e.about,e.wardrobe].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  async function example() {
    wait(true);
    try {
      const response = await fetch('./reel/product-shot.jpg');
      if (!response.ok) throw Error('Could not open this example. Try your own photo.');
      const id = await keep(await response.blob(), 'Example product');
      start({ ...blank(), kind:'prop', name:'Sample bottle', about:'The original bottle shape, lettering and colours', imageIds:[id] });
    } catch (error) { reportReference(error as Error); }
    finally { wait(false); }
  }
  const open = (path[0] ? list.find(e => e.id === path[0]) : fresh) as Book<Cast>|undefined;
  const close = () => { start(undefined); if (path[0]) go('character'); };
  const shots = path[1] === 'shots' && Boolean(open?.imageIds.length);
  return <div className="page">
    <div className="center">
      <Fan names={['Red jacket character', 'Silver hair portrait', 'Captain portrait', 'Young singer portrait', 'Teacher portrait']} />
      <h1 className="display page-title">Your <span className="title-lime">cast</span> and references</h1>
      <p>Save a person, place or thing, then use its @name and pictures to keep shots consistent.</p>
      <div className="row wrap cast-actions">
        <Button tone="lime" size="big" disabled={busy} onClick={() => start(blank())}><Plus size={16} />Create an element</Button>
        <Button busy={busy} onClick={() => void example()}>Try an example</Button>
        <LinkButton href="#/image?train=1">Train an identity</LinkButton>
        <LinkButton href="#/moodboard">Moodboards</LinkButton>
      </div>
    </div>
    {list.length > 0 && <section className="section">
      <div className="section-head el-filter"><h2>Your elements</h2>
        <SearchBox value={search} onChange={filter} label="Find a reference" />
        <Segments label="Show" value={kind} options={[['all','All'],['character','People'],['location','Places'],['prop','Things']]} onChange={setKind}/>
      </div>
      {!show.length && <p role="status" className="dim">No matches. Try another name or select All.</p>}
      <div className="grid grid-5">{show.map(e => {
        const [name, Icon] = KINDS[e.kind];
        return <article key={e.id} className="el">
          <button type="button" aria-label={'Edit ' + e.name} onClick={() => go('character/' + e.id)}>
            {e.imageIds[0] ? <Pic id={e.imageIds[0]} /> : <span className="el-none"><Icon size={34} /></span>}
          </button>
          <strong>{e.name}<Badge tone="soft">{name}</Badge></strong><small>{e.about}</small>
          <div className="row wrap">
            {e.imageIds.length > 0 && <LinkButton tone="lime" size="small" href={to('character/' + e.id + '/shots')}>Shots &amp; sheets</LinkButton>}
            <LinkButton size="small" href={to('image/create', { prompt:'@' + handle(e.name) + ' ' })}>Picture</LinkButton>
            <LinkButton size="small" href={to('video/create', { prompt:'@' + handle(e.name) + ' ' })}>Clip</LinkButton>
            {e.kind === 'character' && e.imageIds[0] && <PhotoTool tool="character-sheet" id={e.imageIds[0]} name={e.name}/>}
          </div>
        </article>;
      })}</div>
    </section>}
    <section className="section grid grid-3 keep-1">
      <div className="panel"><b className="el-step">1</b><h3>Add pictures</h3><p className="dim">Use your own pictures or choose from Library.</p></div>
      <div className="panel"><b className="el-step">2</b><h3>Say what matters</h3><p className="dim">Describe the face, outfit or setting you want to preserve.</p></div>
      <div className="panel"><b className="el-step">3</b><h3>Write @name</h3><p className="dim">We add your description and any pictures the model accepts. New angles need an image model. <a href="#/sources"><u>Set up a model</u></a></p></div>
    </section>
    <Dialog open={Boolean(open)} onClose={close} width={700} title={open?.name || 'New element'}>
      {open && (shots ? <Shots key={open.id} cast={open}/> : <Editor key={open.id} first={open} onClose={close}/>)}
    </Dialog>
  </div>;
}
