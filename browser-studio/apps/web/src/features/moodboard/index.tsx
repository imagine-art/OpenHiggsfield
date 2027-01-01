import { examplePicture } from '../../kit/example-picture.ts';
import type { Board } from '@openhiggsfield/contracts';
import { boards, elements, keep, mainColours, newId } from '@openhiggsfield/studio-core';
import { Button, Empty, IconButton, LinkButton, toast } from '@openhiggsfield/ui';
import { ArrowLeft, ArrowRight, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { Fan } from '../../kit/fan.tsx';
import { useAsset, useLive } from '../../kit/live.ts';
import { HistoryActions, reorder, report, requiredPicture, SheetButton, storePictures } from '../../kit/looks/sheet.tsx';
import { MediaButton } from '../../kit/media-pick.tsx';
import { picture, save, type Media } from '../../kit/media.ts';
import { paletteFile } from './palette-file.ts';
import { checkpoint, snapshot, VersionMenu, type Book } from '../../kit/reference-book.tsx';
import { exportReferences } from '../../kit/reference-export.ts';
import { libraryPicture } from '../../kit/reference-media.ts';
import { go, to } from '../../kit/router.ts';
import { useDocumentHistory } from '../../kit/use-document-history.ts';
import './moodboard.css';

function Pic({ id }: { id: string }) {
  const url = useAsset(id);
  return url ? <img src={url} alt="" loading="lazy" /> : <span className="small dim">Waiting for picture</span>;
}

async function palette(ids: string[], signal: AbortSignal) {
  if (!ids.length) return [];
  const canvas = document.createElement('canvas');
  const cols = Math.ceil(Math.sqrt(ids.length));
  canvas.width = cols * 64;
  canvas.height = Math.ceil(ids.length / cols) * 64;
  const g = canvas.getContext('2d')!;
  for (const [index, id] of ids.entries()) {
    signal.throwIfAborted();
    const bitmap = await picture(await requiredPicture(id));
    g.drawImage(bitmap, (index % cols) * 64, Math.floor(index / cols) * 64, 64, 64);
    bitmap.close();
  }
  return mainColours(g.getImageData(0, 0, canvas.width, canvas.height).data, 6);
}

function One({ board: b }: { board: Book<Board> }) {
  const [busy, wait] = useState(false);
  const [status, tell] = useState('Saved in this browser');
  const [paletteState, describe] = useState<'reading'|'ready'|'failed'>('reading');
  const saveIndex = useRef(0);
  const linked = useLive(elements.items).filter(e => (e as { board?: Board }).board?.id === b.id);
  const versions = b.versions ?? [];
  function persist(next: Board, bookmark = false) {
    const current = boards.find(b.id) as Book<Board> | undefined;
    if (!current) return;
    const item: Book<Board> = bookmark ? checkpoint<Board>(next, current.versions) :
      { ...snapshot<Board>(next), versions:current.versions };
    const index = ++saveIndex.current;
    tell('Saving…');
    void boards.save(item).then(() => {
      if (index === saveIndex.current) tell('Saved in this browser');
    }, () => {
      if (index === saveIndex.current) tell('Save failed. Free up space and try Save again.');
    });
  }
  const history = useDocumentHistory(snapshot<Board>(b), previous => persist({ ...previous, palette: previous.imageIds.join() === b.imageIds.join() ? b.palette : [] }), !busy);
  function change(next: Board, field?: string) {
    history.record(snapshot<Board>(next), field);
    persist(next);
  }

  // A picture may have been added from Library. Re-read on open and ignore slow results after Undo.
  const ids = b.imageIds.join();
  useEffect(() => {
    const controller = new AbortController();
    describe('reading');
    void palette(b.imageIds, controller.signal).then(colours => {
      const current = boards.find(b.id);
      if (controller.signal.aborted || !current || current.imageIds.join() !== ids) return;
      if (current.palette.join() !== colours.join()) persist({ ...current, palette: colours });
      describe('ready');
    }, error => {
      if (!controller.signal.aborted) { describe('failed'); report(error); }
    });
    return () => controller.abort();
  }, [ids]);

  async function add(media: Media[]) {
    wait(true);
    try {
      const imageIds = await storePictures(media, b.imageIds);
      const now = boards.find(b.id);
      if (now && imageIds.length !== b.imageIds.length) change({ ...now, imageIds, palette: [] });
    } catch (error) { report(error); }
    finally { wait(false); }
  }
  async function remove() {
    if (!confirm('Delete this moodboard and its versions? Looks pinned to cast members and Library pictures are kept.')) return;
    try { await boards.remove(b.id); go('moodboard'); }
    catch (error) { report(error); }
  }
  const prompt = [b.note.trim(), b.palette.length ? 'Colours: ' + b.palette.join(', ') : ''].filter(Boolean).join('. ');
  async function useCover() {
    wait(true);
    try {
      const cover = b.imageIds[0]!;
      const ref = await libraryPicture(cover,b.name);
      go('image/create', { prompt, ref: ref.id });
    } catch (error) { report(error); }
    finally { wait(false); }
  }
  return <div className="page">
    <div className="page-head">
      <div className="row grow board-heading">
        <a className="icon-btn" href="#/moodboard" aria-label="All moodboards"><ArrowLeft size={17} /></a>
        <input className="board-name display" aria-label="Name" value={b.name} onChange={e => change({ ...b, name: e.target.value }, 'name')} />
      </div>
      <div className="row wrap">
        <HistoryActions history={history} busy={busy}/>
        <Button size="small" disabled={busy || paletteState !== 'ready'} onClick={() => persist(b, true)}>Save</Button>
        <SheetButton sheet={{ name: b.name, details: b.note, imageIds: b.imageIds, palette: b.palette }} disabled={busy || paletteState !== 'ready'} />
        <IconButton label="Delete moodboard" disabled={busy} onClick={() => void remove()}><Trash2 size={16} /></IconButton>
        {busy ? <span role="status">Reading pictures…</span> : <MediaButton accept="image" many label="Add pictures" className="btn btn-lime" onPick={items => void add(items)}>
          <ImagePlus size={15} />Add pictures
        </MediaButton>}
      </div>
    </div>
    <fieldset className="row wrap mood-versions" disabled={busy || paletteState !== 'ready'}>
      <small className="dim">Save keeps a version you can restore.</small>
      <VersionMenu versions={versions} read={next => change(next)} />
      <Button size="small" onClick={() => void exportReferences('moodboard', b,
        [...b.imageIds, ...versions.flatMap(v => v.value.imageIds)]).catch(report)}>Export all versions</Button>
      {linked.length > 0 && <>In use by {linked.map(e => <LinkButton key={e.id} size="small" href={to('character/' + e.id)}>{e.name}</LinkButton>)}</>}
    </fieldset>
    <div className="mood-info">
      <textarea className="input" aria-label="Notes" placeholder="What ties these pictures together?" value={b.note} onChange={e => change({ ...b, note: e.target.value }, 'note')} />
      <div className="mood-palette">{paletteState === 'ready' && b.palette.length ? b.palette.map(c =>
        <button key={c} type="button" style={{ background: c }} aria-label={`Copy ${c}`} title={`Copy ${c}`} onClick={async () => {
          try { await navigator.clipboard.writeText(c); toast(`${c} copied.`); }
          catch { toast(`Copy this colour manually: ${c}`, { bad: true }); }
        }}><span>{c}</span></button>) : <p className="faint small">{paletteState === 'reading' ? 'Finding colours…' :
          paletteState === 'failed' ? 'A picture could not be opened. Remove it or replace it.' : 'Add pictures to see the main colours here.'}</p>}</div>
    </div>
    <div className="row between wrap mood-actions">
      <span className="small dim" role="status">{status}</span>
      {paletteState === 'ready' && <div className="row wrap">
        {b.palette.length > 0 && (['css', 'svg'] as const).map(format =>
          <Button key={format} disabled={busy} onClick={() => {
            try { save(paletteFile(b.palette, format), 'moodboard-palette.' + format); }
            catch (error) { report(error); }
          }}>Download {format.toUpperCase()} palette</Button>)}
        {prompt && <LinkButton href={to('image/create', { prompt })}>Use this look</LinkButton>}
        {!!b.imageIds.length && <Button disabled={busy} onClick={() => void useCover()}>Use first picture and colours</Button>}
      </div>}
    </div>
    {b.imageIds.length ? <div className="mood-wall">{b.imageIds.map((id,i) => <figure key={id}>
      <Pic id={id} />
      <div className="row">
        <IconButton label={`Move picture ${i + 1} earlier`} disabled={busy || !i} onClick={() => change({ ...b, imageIds: reorder(b.imageIds, i, i-1) })}><ArrowLeft size={16}/></IconButton>
        <IconButton label={`Move picture ${i + 1} later`} disabled={busy || i === b.imageIds.length-1} onClick={() => change({ ...b, imageIds: reorder(b.imageIds, i, i+1) })}><ArrowRight size={16}/></IconButton>
        <IconButton label="Remove picture" disabled={busy} onClick={() => change({ ...b, imageIds: b.imageIds.filter(x => x !== id), palette: [] })}><X size={16} /></IconButton>
      </div>
    </figure>)}</div> : <Empty icon={<ImagePlus size={30} />} title="Empty wall">Add pictures from your computer or Library, or try an example from Add pictures.</Empty>}
  </div>;
}

export default function Moodboard({ path }: PageProps) {
  const list = useLive(boards.items);
  const ready = useLive(boards.ready);
  const [busy, wait] = useState(false);
  const board = list.find(b => b.id === path[0]);
  async function create(example: boolean) {
    wait(true);
    try {
      const imageIds: string[] = [];
      if (example) for (const name of ['amber-dunes', 'night-crossing', 'ember-tide']) {
        imageIds.push(await keep(await examplePicture('./reel/' + name + '.avif'), name + '.jpg'));
      }
      const b: Board = { id: newId('board'), name: example ? 'Example · After sunset' : 'New moodboard',
        note: example ? 'A quiet harbour after sunset, pinpoints of orange reflected in dark water.' : '', imageIds, palette: [], createdAt: Date.now() };
      await boards.save(b);
      go('moodboard/' + b.id);
    } catch (error) { report(error); }
    finally { wait(false); }
  }
  if (path[0]) return board ? <One key={board.id} board={board} /> : ready ? <Empty title="That moodboard is not in this browser" action={<LinkButton href="#/moodboard">All moodboards</LinkButton>} /> : null;
  return <div className="page">
    <div className="center">
      <Fan names={['Paper temple', 'Silk red', 'Forest fog leaf', 'Sea at dawn']} />
      <h1 className="display page-title">Find the <span className="title-lime">look</span> first</h1>
      <p>Collect pictures, see their shared colours, and carry the look into your prompts.</p>
      <div className="row wrap mood-start">
        <Button tone="lime" size="big" disabled={busy} onClick={() => void create(false)}><Plus size={16} />New moodboard</Button>
        <Button disabled={busy} onClick={() => void create(true)}>Try a sunset board</Button>
      </div>
    </div>
    {list.length > 0 && <section className="section grid grid-4">{list.map(b => <a key={b.id} className="mood-card" href={`#/moodboard/${b.id}`}>
      <span>{b.imageIds.slice(0, 4).map(id => <Pic key={id} id={id} />)}</span>
      <i>{b.palette.map(c => <em key={c} style={{ background: c }} />)}</i>
      <strong>{b.name || 'Untitled board'}</strong><small>{b.imageIds.length} pictures</small>
    </a>)}</section>}
  </div>;
}
