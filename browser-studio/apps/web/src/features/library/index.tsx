import type { Creation, MediaKind } from '@openhiggsfield/contracts';
import { addCreation, annotateFiles, creations, moveToTrash, trash } from '@openhiggsfield/studio-core';
import { Button, Compare, Dialog, Empty, IconButton, Pick, SearchBox, Segments, toast } from '@openhiggsfield/ui';
import { Check, Clapperboard, Film, Heart, Images, MonitorUp, SplitSquareHorizontal, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { useLive } from '../../kit/live.ts';
import { checkMedia } from '../../kit/media.ts';
import { opened } from '../../kit/mcp.ts';
import { CreationCard, Media, Viewer } from '../../kit/results.tsx';
import { to } from '../../kit/router.ts';
import { modelsOf, suggestedModel } from '../../kit/studio.ts';
import { SequenceDialog } from './sequence-dialog.tsx';
import { DetailsDialog, filename, TrashDialog } from './organize.tsx';
import { selectRange } from './selection.ts';
import './library.css';

type Filter = 'all' | MediaKind | 'favourites';
const filters = [['all', 'All'], ['image', 'Images'], ['video', 'Videos'], ['audio', 'Sounds'], ['favourites', 'Favourites']] as const;
function Selection({ items, collections, clear }: { items: Creation[]; collections: string[]; clear: () => void }) {
  const [action, setAction] = useState<'compare' | 'edit' | 'details'>();
  const [busy, wait] = useState(false);
  const [a, b] = items;
  const pair = items.length === 2 && a?.kind === 'image' && b?.kind === 'image';
  const model = pair && suggestedModel(modelsOf('video').filter((m) => m.slots.start && m.slots.end && !m.slots.video?.required && !m.slots.audio?.required));
  const liked = items.every((c) => c.favourite);
  async function change(action: 'favourite' | 'trash') {
    wait(true);
    try {
      const ids = items.map(row => row.id);
      if (action === 'trash') {
        await moveToTrash(ids);
        toast('Moved to Trash in Library.');
      } else await annotateFiles(ids, { favourite: !liked });
      clear();
    } catch (error) { toast((error as Error).message, { bad: true }); wait(false); }
  }
  return <div className="library-selection row wrap">
    <div className="row"><span className="small">{items.length} selected</span>
      <IconButton label="Clear selection" onClick={clear}><X size={16} /></IconButton>
      <IconButton label={liked ? 'Remove selected favourites' : 'Favourite selection'} disabled={busy} onClick={() => void change('favourite')}><Heart size={16} fill={liked ? 'currentColor' : 'none'} /></IconButton>
      <IconButton label="Move to Trash" disabled={busy} onClick={() => void change('trash')}><Trash2 size={16} /></IconButton>
    </div>
    <Button onClick={() => setAction('details')}>{items.length === 1 ? 'Edit details' : 'Set collection'}</Button>
    {action === 'details' && <DetailsDialog items={items} collections={collections} close={() => setAction(undefined)} onSaved={clear} />}
    {pair && <>
      <Button onClick={() => setAction('compare')}><SplitSquareHorizontal size={14} />Compare</Button>
      <a className="btn btn-soft" href={to('ai/video', { start: a.id, end: b.id, model: model ? `${model.provider}/${model.id}` : undefined })}>
        <Film size={14} />Start &amp; end frames
      </a>
    </>}
    <Button tone="lime" onClick={() => setAction('edit')}><Clapperboard size={15} />New edit</Button>
    {action === 'edit' && <SequenceDialog items={items} close={() => setAction(undefined)} />}
    {pair && action === 'compare' && <Dialog open title="Compare images" width={980} onClose={() => setAction(undefined)}>
      <Compare className="library-compare" before={<Media creation={a} />} after={<Media creation={b} />} />
      <div className="row between library-captions"><span className="cut">{filename(a)}</span><span className="cut">{filename(b)}</span></div>
    </Dialog>}
  </div>;
}

export default function Library({ query }: PageProps) {
  const all = useLive(creations.items);
  const view = useLive(opened);
  const [detail, inspect] = useState<string | undefined>(() => query.get('open') ?? undefined);
  const removed = useLive(trash.items);
  const [showTrash, showRemoved] = useState(false);
  const [show, setShow] = useState<Filter>(filters.find(([k]) => k === query.get('show'))?.[0] ?? 'all');
  const [find, setFind] = useState('');
  const [collection, filter] = useState('');
  const collections = [...new Set(all.flatMap(c => c.collection ? [c.collection] : []))].sort();
  const current = collections.includes(collection) ? collection : '';
  const [sort, setSort] = useState('Newest');
  const [count, setCount] = useState(60);
  const [selected, select] = useState<string[]>([]);
  const anchor = useRef<string | undefined>(undefined);
  const [busy, wait] = useState(false);
  const [over, drag] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const list = all.filter((c) => (show === 'all' || (show === 'favourites' ? c.favourite : c.kind === show)) &&
    (!current || current === c.collection) &&
    [c.title, c.collection, c.description, c.prompt, c.modelName, c.from].join(' ').toLowerCase().includes(find.trim().toLowerCase()));
  if (sort === 'Oldest') list.reverse();
  if (sort === 'Name') list.sort((a, b) => filename(a).localeCompare(filename(b)));
  const visible = list.slice(0, count);
  const finished = new Map(visible.filter(c => c.status === 'done').map(c => [c.id, c]));
  const items = selected.flatMap(id => finished.get(id) ?? []);
  function clear() {
    anchor.current = undefined;
    select([]);
  }
  function reset() { clear(); setShow('all'); setFind(''); filter(''); setSort('Newest'); }
  function toggle(id: string, extend = false) {
    const ids = items.map(item => item.id);
    if (extend && anchor.current && finished.has(anchor.current)) {
      select(selectRange([...finished.keys()], ids, anchor.current, id));
      return;
    }
    anchor.current = id;
    select(ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
  }
  async function upload(files: File[]) {
    if (busy || !files.length) return;
    wait(true);
    let added = 0;
    for (const f of files) {
      try {
        const kind = checkMedia(f, f.name);
        await addCreation(f, { kind, prompt: f.name, from: 'upload', modelName: 'Your file' });
        added++;
      } catch (error) { toast((error as Error).message, { bad: true }); }
    }
    if (added) {
      reset();
      toast(`Added ${added} ${added === 1 ? 'file' : 'files'} to Library.`);
    }
    wait(false);
  }
  return <div className={`page library ${over ? 'library-drop' : ''}`}
    onDragOver={(e) => { e.preventDefault(); drag(true); }}
    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) drag(false); }}
    onDrop={(e) => { e.preventDefault(); drag(false); void upload([...e.dataTransfer.files]); }}>
    <div className="page-head">
      <div><h1 className="display page-title">Library</h1><p>Your files and generations stay in this browser. Download a copy to keep them.</p></div>
      <input ref={file} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/avif,image/gif,video/mp4,video/webm,video/quicktime,audio/*" aria-label="Library files"
        onChange={(e) => { void upload([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <div className="row wrap">
        <a className="btn btn-line" href="#/trust">Back up</a>
        <a className="btn btn-line" href="#/community/projects?links=1">Project links</a>
        <Button onClick={() => showRemoved(true)}><Trash2 size={16} />Trash ({removed.length})</Button>
        <Button tone="lime" onClick={() => file.current?.click()} busy={busy}><Upload size={16} />Import files</Button>
      </div>
      {showTrash && <TrashDialog close={() => showRemoved(false)} onRestore={reset}/>}
    </div>
    {query.get('import') === 'colab' && <button type="button" className="note row wrap" onClick={() => file.current?.click()}>
      <Upload size={18} /><strong>Choose your Colab result</strong>
      <span className="small">Import a downloaded image or clip up to 100 MB.</span>
    </button>}
    <div className="row wrap library-tools">
      <Segments label="Show" value={show} options={filters} onChange={v => { clear(); setShow(v); }} />
      <span className="grow" />
      {!!collections.length && <select className="input" aria-label="Filter collection" value={current} onChange={e => { clear(); filter(e.target.value); }}>
        <option value="">All collections</option>
        {collections.map(name => <option key={name} value={name}>{name}</option>)}
      </select>}
      <SearchBox value={find} onChange={v => { clear(); setFind(v); }} label="Search your work" />
      <Pick label="Sort" value={sort} values={['Newest', 'Oldest', 'Name']} onChange={v => { clear(); setSort(v); }} />
    </div>
    {!list.length && (!all.length ? <button type="button" className="library-empty" onClick={() => file.current?.click()} disabled={busy}>
      <span><MonitorUp size={32} /></span>
      <strong>Drop your files here</strong>
      <span>Photos, videos and audio · Up to 100 MB each</span>
      <span className="btn btn-soft">Choose files</span>
    </button> : <Empty icon={<Images />} title="No matches">Try a different filter or search term.</Empty>)}
    {list.length > 0 && <>
      <div className="row wrap">
        <p className="small dim library-tip">Select files in order to start a new edit. Shift-click a selection button to include a range.</p>
        {finished.size > 1 && <Button size="small" onClick={() => {
          anchor.current = undefined;
          select([...finished.keys()]);
        }}>Select visible ({finished.size})</Button>}
      </div>
      <div className="made-grid library-grid">{visible.map((c) => {
        const index = items.findIndex((i) => i.id === c.id);
        return <div key={c.id} className="library-item" data-selected={index >= 0 || undefined}>
          <CreationCard c={c} onOpen={() => items.length ? toggle(c.id) : inspect(c.id)} />
          {c.status === 'done' && <button type="button" aria-pressed={index >= 0} aria-label={`Select ${filename(c)}`} className="library-toggle" onClick={e => toggle(c.id, e.shiftKey)}>
            {index >= 0 ? index + 1 : <Check size={14} />}</button>}
          <div className="library-meta row"><span className="grow cut">{filename(c)}</span><small>{c.kind}</small></div>
        </div>;
      })}</div>
      {list.length > count && <Button onClick={() => setCount(count + 60)}>Show more</Button>}
    </>}
    {!!items.length && <Selection items={items} clear={clear} collections={collections} />}
    <Viewer id={view ?? detail} onClose={() => { inspect(undefined); opened.set(undefined); }} />
  </div>;
}
