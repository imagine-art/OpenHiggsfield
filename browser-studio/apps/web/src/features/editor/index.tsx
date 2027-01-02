import { sampleClip } from '../../kit/reel.ts';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Archive, FolderOpen, Film, ImagePlus, Music, Plus, Save, Video } from 'lucide-react';
import { addClip, addCreation, asset, creations, editDraftUpdates, edits, getEditDrafts, lengthOf, newEdit, notesFor, type Edit } from '@openhiggsfield/studio-core';
import { Button, Empty, toast } from '@openhiggsfield/ui';
import type { PageProps } from '../../features.ts';
import { lengthOfMedia } from '../../kit/duration.ts';
import { IncludedFiles, type FileReview } from '../../kit/included-files.tsx';
import { useLive } from '../../kit/live.ts';
import { clock, ending, kindOf, save, type Media } from '../../kit/media.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { go, to } from '../../kit/router.ts';
import type { Room, RoomSummary } from './room.ts';
import './room.css';

const Linked = lazy(() => import('./linked-edit.tsx'));
const message = (error: unknown) => (error as Error)?.message || 'The operation failed. Check browser storage and try again.';
const pathFor = (id: string) => 'editor/' + encodeURIComponent(id);
const flatten = (e: Edit) => !!(e.titles.length || e.captions?.length || e.moments?.length ||
  e.clips.some(c => c.framing || c.transition) || e.sounds.some(s => s.follow || s.fadeIn || s.fadeOut || s.lower));
function summary(project: RoomSummary, id: string, sourceId?: string): Edit {
  const { width, height, title, clips, duration, updatedAt } = project;
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
  const unit = gcd(width, height);
  return { ...newEdit(title), id, updatedAt, aspect: width / unit + ':' + height / unit,
    room: { id: project.id, clips, duration, sourceId } };
}
function named(blob: Blob, title: string) {
  const suffix = ending(blob.type);
  const name = title.replace(/[/\\:*?"<>|]/g, '-').trim() || 'Studio file';
  return new File([blob], /\.[a-z0-9]{2,5}$/i.test(name) || suffix === 'bin' ? name : name + '.' + suffix, { type:blob.type });
}

function Projects({ list }: {list: Edit[]}) {
  useLive(editDraftUpdates);
  const [shape, setShape] = useState('16:9');
  const [restore, setRestore] = useState<File | 'recover'>();
  const [busy, setBusy] = useState(false);
  const [problem, fail] = useState('');
  const file = useRef<HTMLInputElement>(null);
  async function recover(frame: HTMLIFrameElement) {
    if (!restore) return;
    try {
      const room = editorOf(frame);
      const found = restore === 'recover' ? await room.list() : [await room.restore(restore)];
      for (const project of found) {
        const known = list.find(e => e.room?.id === project.id);
        const edit = summary(project, known?.id ?? newEdit().id, known?.room?.sourceId);
        await edits.save(edit);
        if (restore !== 'recover') go(pathFor(edit.id));
      }
      if (restore === 'recover') toast(found.length + ' multitrack projects found in this browser.');
    } catch (error) { fail(message(error)); }
    finally { setRestore(undefined); setBusy(false); }
  }
  return <section className="room-hub">
    <h1>Editing Room</h1>
    <p>Cut clips, mix sound and animate titles on a timeline, then export a movie.</p>
    <div className="room-start">
      <div className="stack">
        <label>Frame shape <select aria-label="Frame shape" value={shape} onChange={e => setShape(e.target.value)}>
          <option>16:9</option><option>9:16</option><option>1:1</option><option>4:5</option>
        </select></label>
        <Button tone="lime" onClick={() => go('editor/new', {shape})}><Plus size={17}/>New multitrack edit</Button>
        <input ref={file} hidden type="file" accept=".zip" onChange={e => {
          const source = e.target.files?.[0]; e.target.value = '';
          if (source) { fail(''); setBusy(true); setRestore(source); }
        }}/>
        <Button disabled={busy} onClick={() => file.current?.click()}><Archive size={16}/>Open project archive</Button>
        <a className="chip" href={to('editor', {tool:'moments'})}>Edit a tracked or masked section</a>
      </div>
      <a className="room-example" href={to('editor/new', {example:'car'})}>
        <img src="./reel/after-hours.avif" alt="Car on a night drive" />
        <span>Try a sample clip</span>
      </a>
    </div>
    <div className="row"><h2 className="grow">Your edits</h2>
      <button className="chip" disabled={busy} onClick={() => { fail(''); setBusy(true); setRestore('recover'); }}>Find local projects</button>
    </div>
    {restore && <iframe hidden title="Read project files" src="./editing-room.html" onLoad={e => void recover(e.currentTarget)}/>}
    {busy && <p role="status">Reading project files…</p>}
    {problem && <p role="alert">{problem}</p>}
    {!list.length && <p>Projects stay in this browser. Download a project archive to keep a copy with its media.</p>}
    {list.map(edit => <article className="room-item" key={edit.id}>
      <a className="grow" href={to(pathFor(edit.id))}><Film size={18}/><div><strong>{edit.name || 'Untitled edit'}</strong>
        <small>{edit.room ? 'Multitrack' : 'Linked timeline'} · {clock(lengthOf(edit))} · {edit.aspect}{getEditDrafts(edit.id).length ? ' · Local recovery needed' : ''}</small></div></a>
      {!edit.room && <a className="chip" href={to('editor/new', {copy: edit.id})}>{flatten(edit) || edit.layers?.length ? 'Copy as one clip' : 'Copy tracks'}</a>}
    </article>)}
  </section>;
}

function editorOf(frame: HTMLIFrameElement) {
  const editor = (frame.contentWindow as (Window & {editingRoom?: Room}) | null)?.editingRoom;
  if (!editor) throw Error('The Editing Room did not load. Reload the studio in a recent browser.');
  return editor;
}

function Session({ project, source, query }: {project?: Edit; source?: Edit; query: URLSearchParams}) {
  const [draft] = useState(() => project ?? newEdit(source ? source.name + ' · Copy' : query.has('example') ? 'Night drive · Example' : undefined));
  const [title, setTitle] = useState(draft.name);
  const [status, setStatus] = useState('Opening the editor…');
  const [error, fail] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [included, check] = useState<FileReview>();
  const [control] = useState(() => new AbortController());
  const room = useRef<Room>(undefined);
  const sourceId = source?.id ?? draft.room?.sourceId;
  const opening = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; queueMicrotask(() => { if (!here.current) control.abort(); }); };
  }, [control]);

  async function open(frame: HTMLIFrameElement) {
    if (opening.current) return;
    opening.current = true;
    try {
      const editor = room.current = editorOf(frame);
      const files = new Map<string, Blob>();
      let initial = { ...draft };
      const shape = query.get('shape');
      if (!project && shape && ['16:9','9:16','1:1','4:5'].includes(shape)) initial.aspect = shape;
      async function clip(blob: Blob, name: string, duration?: number) {
        const kind = kindOf(blob);
        if (!kind) throw Error('Choose a picture, audio file or video.');
        const length = duration ?? (kind === 'image' ? 3 : await lengthOfMedia(blob, kind));
        const assetId = crypto.randomUUID();
        files.set(assetId, blob);
        initial = addClip(initial, {kind, assetId, name, length, full:length});
      }
      if (source) {
        initial.aspect = source.aspect;
        if (flatten(source) || source.layers?.length) {
          const { exportTimeline } = await import('../../kit/edit-renderer/transport.ts');
          let master: Blob | undefined;
          await exportTimeline(source, control.signal, value => setStatus('Rendering copy · ' + Math.round(value * 100) + '%'),
            undefined, blob => { master = blob; });
          control.signal.throwIfAborted();
          if (!master) throw Error('Could not render the linked timeline. Check its original files and try again.');
          await clip(master, source.name, lengthOf(source));
        } else initial = { ...initial, clips: source.clips, sounds: source.sounds };
      }
      if (query.get('example') === 'car') {
        const response = await fetch(sampleClip('after-hours'), {signal:control.signal});
        if (!response.ok) throw Error('Could not open the example. Try a file from your Library.');
        await clip(await response.blob(), 'Night drive.mp4');
      }
      const add = query.get('add');
      let imported: File | undefined;
      if (add) {
        await creations.load();
        const item = creations.find(add);
        const blob = await asset(item?.assetId);
        if (!item || !blob) throw Error('This file is missing. Go to Library and choose another.');
        imported = named(blob, item.title || item.prompt.slice(0,48) || item.modelName);
        if (!project) await clip(imported, imported.name);
      }
      control.signal.throwIfAborted();
      await editor.open(initial, {
        async file(id, name) {
          const blob = files.get(id) ?? await asset(id);
          return blob ? named(blob, name) : undefined;
        },
        async saved(info) {
          await edits.save(summary(info, draft.id, sourceId));
          setTitle(info.title);
        },
        async rendered(blob) {
          const kind = kindOf(blob);
          if (!kind) throw Error('Download this format from the editor’s export panel.');
          const edit = edits.find(draft.id);
          await addCreation(blob, { kind, prompt: edit?.name || draft.name, from:'editor', modelName:'Editing Room',
            editId:draft.id, aspect:edit?.aspect, duration:String(edit?.room?.duration ?? 0) });
          toast('Export saved to Library.');
        },
        close() { go('editor'); }, status:setStatus, error:fail,
      });
      files.clear();
      if (!here.current) return;
      setReady(true);
      setStatus('');
      history.replaceState(history.state, '', to(pathFor(draft.id)));
      if (project && imported) {
        await editor.add(imported);
        toast('Added to project media. Drag the file onto a track.');
      }
    } catch (e) { if (!control.signal.aborted) { fail(message(e)); setStatus(''); } }
  }
  async function run(action: (editor: Room) => Promise<void>) {
    if (!room.current || busy) return;
    setBusy(true); fail('');
    try { await action(room.current); }
    catch (e) { fail(message(e)); }
    finally { setBusy(false); setStatus(''); }
  }
  function add(media: Media[]) {
    for (const m of media) URL.revokeObjectURL(m.url);
    void run(async editor => {
      for (const m of media) { setStatus('Adding ' + m.name); await editor.add(named(m.blob, m.name)); }
      toast('Added to project media. Drag files onto the timeline.');
    });
  }
  return <section className="room-session">
    <div className="room-controls">
      <Button size="small" disabled={busy} onClick={() => {
        if (!ready) { control.abort(); go('editor'); }
        else void run(async editor => { await editor.save(); go('editor'); });
      }}><FolderOpen size={15}/>{ready ? 'Save & close' : 'Back to edits'}</Button>
      {ready && <>
        <form onSubmit={e => { e.preventDefault(); if (title.trim()) void run(editor => editor.rename(title.trim())); }}>
          <input aria-label="Project name" required value={title} onChange={e => setTitle(e.target.value)} onBlur={() => {
            const saved = edits.find(draft.id)?.name || draft.name;
            if (!title.trim()) setTitle(saved);
            else if (title.trim() !== saved) void run(editor => editor.rename(title.trim()));
          }}/>
        </form>
        <fieldset disabled={busy}>
          <MediaButton accept="image" label="Add pictures from Library" many onPick={add}><ImagePlus size={16}/>Picture</MediaButton>
          <MediaButton accept="video" label="Add clips from Library" many onPick={add}><Video size={16}/>Video</MediaButton>
          <MediaButton accept="audio" label="Add sound from Library" many onPick={add}><Music size={16}/>Sound</MediaButton>
          <button className="chip" onClick={() => void run(async editor => { await editor.save(); toast('Project saved.'); })}><Save size={15}/>Save</button>
          <button className="chip" title="Include the original media and editable timeline" onClick={() => void run(async editor => {
            setStatus('Checking project files…');
            const files = (await editor.sources()).map(({ full, uses, ...file }) => ({ ...file, notes: notesFor(file.kind, full, uses) }));
            check({ files, skipsMissing: true, async save() {
              try { save(await editor.archive(), title.replace(/[^\p{L}\p{N} -]/gu,'_') + '.studio.zip'); }
              finally { setStatus(''); }
            } });
          })}><Archive size={15}/>Download project</button>
        </fieldset>
        {sourceId && <a className="chip" href={to(pathFor(sourceId))}>Original timeline</a>}
      </>}
      {status && <span role="status">{status}</span>}
      {error && <span role="alert">{error}</span>}
    </div>
    {included && <IncludedFiles review={included} onClose={() => check(undefined)} />}
    <div className="room-window"><iframe src="./editing-room.html" title="Multitrack editor" allow="fullscreen" onLoad={e => void open(e.currentTarget)}/></div>
  </section>;
}

export default function EditingRoom(props: PageProps) {
  const list = useLive(edits.items);
  const ready = useLive(edits.ready);
  const {path, query} = props;
  const id = path[0];
  const project = list.find(e => e.id === id);
  const copy = query.get('copy');
  const source = list.find(e => e.id === copy && !e.room);
  if (!ready) return <p role="status">Finding your projects…</p>;
  if ((id && id !== 'new' && !project) || (copy && !source))
    return <Empty title="This project is missing on this device" action={<a href="#/editor">See all edits</a>}/>;
  if ((project && !project.room) || (!id && query.get('tool') === 'moments'))
    return <Suspense fallback="Opening linked timeline…"><Linked {...props}/></Suspense>;
  if (!id && !query.has('add')) return <Projects list={list}/>;
  return <Session key={id + '?' + query.toString()} project={project} source={source} query={query}/>;
}
