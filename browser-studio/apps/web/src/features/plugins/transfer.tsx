import { creations } from '@openhiggsfield/studio-core';
import { Button, Empty, IconButton, Spinner, toast } from '@openhiggsfield/ui';
import { ArrowLeft, ArrowUpRight, Download, ImagePlus, LockKeyhole, Redo2, Undo2, Video, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { useKept, useLive } from '../../kit/live.ts';
import { toMedia, type Media } from '../../kit/media.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { MakerMark } from '../../kit/model-pick.tsx';
import { pluginLinks } from '../../kit/plugin-links.ts';
import { libraryReference } from '../../kit/reference-media.ts';
import { to } from '../../kit/router.ts';
import { useDocumentHistory } from '../../kit/use-document-history.ts';
import { downloadKit, findHost, prepare, type Preview } from './adapter.ts';
import { Compose } from './compose.tsx';
import { designLink, transferLink } from './links.ts';
import { SelectLayer } from './selection.tsx';
import type { Host } from './types.ts';
import './plugins.css';

type Link = typeof pluginLinks[number];
type Operation = { what: string; at: number };
const picture = (link: Link) => './reel/' + link.cover + '.jpg';
const report = (error: unknown) => toast(error instanceof Error ? error.message : 'Could not open this file. Choose another one.', { bad: true });

export default function Transfer({ path, query }: PageProps) {
  const use = query.get('use') || undefined;
  const all = useLive(creations.items);
  const ready = useLive(creations.ready);
  const chosen = use ? all.find(c => c.id === use && c.status === 'done') : undefined;
  const link = pluginLinks.find(item => item.id === path[0]);
  const host = link && findHost(link.id);
  const options = pluginLinks.filter(item => chosen?.kind !== 'video' || findHost(item.id)?.video);
  if (path.length && (!host || path.length !== 2 || path[1] !== 'transfer')) return <Empty page title="Plugin unavailable"
    action={<a className="btn btn-lime" href="#/plugins">Choose another app</a>}>This address does not match an available plugin.</Empty>;

  if (!link || !host) return <section className="page plugin-page">
    <div className="page-head"><div>
      <h1 className="display page-title">Plugins</h1>
      <p>Choose an app to turn a Studio picture or clip into an editable layer, timeline, model or file you can share.</p>
    </div><a className="btn btn-soft" href="#/library">Library</a></div>
    {use && <p className="note">{chosen ? 'Selected · ' + (chosen.title || chosen.modelName) : ready ? 'The selected file is missing. Choose another file inside the plugin.' : 'Opening Library…'}</p>}
    <div className="plugin-cards">{options.map(item =>
      <a className="card" key={item.id} href={transferLink(item.id, use)}>
        <img className="art" src={picture(item)} alt="" />
        <strong>{item.name}<ArrowUpRight size={15} /></strong><small>{item.about}</small>
      </a>)}</div>
  </section>;

  return <Workspace key={host.id} host={host} link={link} incoming={use} />;
}

function Workspace({ host, link, incoming }: { host: Host; link: Link; incoming?: string }) {
  const key = 'plugins.' + host.id;
  const [allowed, grant] = useState(false);
  const [last, remember] = useKept<Operation | null>(key + '.last', null);
  const [saved, rememberSelection] = useKept(key + '.selection', '');
  const [prompt, setPrompt] = useKept(key + '.prompt', '');
  const [installed, setInstalled] = useKept(key + '.ready', false);
  const [selection, select] = useState(incoming || saved);
  const record = useLive(creations.items).find(c => c.id === selection && c.status === 'done');
  const use = record?.id;
  const previous = useRef(incoming);
  useEffect(() => {
    if (previous.current === incoming) return;
    previous.current = incoming;
    if (incoming && incoming !== selection) {
      grant(false);
      select(incoming);
    }
  }, [incoming, selection]);
  const note = (what: string) => remember({ what, at: Date.now() });
  function change(id: string) {
    select(id);
    rememberSelection(id);
    // Keep refresh on the latest local revision without remounting the live session.
    window.history.replaceState(window.history.state, '', transferLink(host.id, id));
  }
  function disconnect() {
    grant(false);
    change('');
    setPrompt('');
    note('Access revoked');
    toast('Preview, selection and draft cleared. Library files and previous downloads remain.');
  }
  function download(preview?: Preview) {
    try {
      downloadKit(host, preview);
      note(preview ? 'Artwork download requested' : 'Setup download requested');
    } catch (error) { report(error); }
  }

  return <div className="page plugin-page">
    <nav className="pills plugin-switch" aria-label="Plugins">
      <a className="pill" href={to('plugins', { use })}><ArrowLeft size={14} />All plugins</a>
      {pluginLinks.filter(item => record?.kind !== 'video' || item.id === host.id || findHost(item.id)?.video)
        .map(item => <a key={item.id} aria-current={item.id === host.id ? 'page' : undefined}
          className="pill" href={transferLink(item.id, use)}>{item.name}</a>)}
    </nav>
    <div className="page-head plugin-title"><div>
      <h1 className="display page-title">{host.name}</h1><p>{host.summary}</p>
    </div><div className="row wrap">
      <a className="btn btn-soft" href={designLink(host.id, allowed && record?.kind === 'image' ? use : undefined)}>{host.id === 'slack' ? 'Design and share in Slack'
        : host.id === 'blender' ? 'Design and pair Blender' : 'Open design editor'}</a>
      {host.setup && <Button tone="line" onClick={() => download()}><Download size={15} />Download setup</Button>}
      {allowed && <Button onClick={disconnect}><LockKeyhole size={15} />Revoke access</Button>}
    </div></div>
    <div className="row wrap plugin-status">
      <span>{installed ? 'Marked ready by you' : 'Installation unverified'}</span>
      <span>{allowed ? 'Allowed for this visit' : 'No access'}</span>
      {last && <span role="status">{last.what} · {new Date(last.at).toLocaleString()}</span>}
    </div>
    {allowed ? <Session host={host} link={link} selected={selection} onChange={change} prompt={prompt}
      setPrompt={setPrompt} download={download} /> :
      <section className="plugin-welcome">
        <img src={picture(link)} alt="" />
        <div className="stack">
          <MakerMark name={host.name} size={38} />
          <h2>{selection ? 'Open your selection' : link.about}</h2>
          {record && <p className="small dim">{record.title || record.prompt.slice(0, 80) || record.modelName}</p>}
          <p>Allow this page to prepare files for {host.name} until you leave or revoke access. Your draft stays in this browser. New files and results are saved to Library on this device.</p>
          <p className="dim">This browser can’t check installed apps. Make a ZIP here and open it later on a computer with {host.name}. No automatic uploads or changes to your projects.</p>
          {host.id === 'slack' && <p className="dim">{host.steps[0]}</p>}
          <Button tone="lime" size="big" onClick={() => { grant(true); rememberSelection(selection); note('Access allowed'); }}>
            {selection ? 'Allow and preview' : 'Allow file preparation'}
          </Button>
          {selection && <Button tone="plain" onClick={() => change('')}>Start without this file</Button>}
        </div>
      </section>}
    <section className="plugin-guide">
      <div className="row between wrap">
        <h2>Use with {host.name}</h2>
        <label className="row small"><input type="checkbox" checked={installed} onChange={e => setInstalled(e.target.checked)} />I have {host.name} ready</label>
      </div>
      <ol>{host.steps.map((step, index) => <li key={step}><span>{index + 1}</span>{step}</li>)}</ol>
      <p className="dim"><strong>Undo in {host.name}</strong> {host.undo}</p>
      <p className="small faint">Revoking browser access stops work here. Remove installed tools or permissions separately in {host.name}.</p>
    </section>
  </div>;
}

interface SessionProps {
  host: Host;
  link: Link;
  selected: string;
  onChange(id: string): void;
  prompt: string;
  setPrompt(value: string): void;
  download(preview: Preview): void;
}

function Session({ host, link, selected, onChange, prompt, setPrompt, download }: SessionProps) {
  const [working, setWorking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [opened, setOpened] = useState<{ id: string; preview?: Preview; error?: string }>();
  const preview = opened?.id === selected ? opened.preview : undefined;
  const error = opened?.id === selected ? opened.error : undefined;
  const preparing = !!selected && !preview && !error;
  const busy = working || saving || preparing;
  const history = useDocumentHistory(selected, onChange, !busy);
  const fromChat = useLive(creations.items).filter(c => c.from === 'agent' && c.status === 'done'
    && c.assetId && (c.kind === 'image' || (host.video && c.kind === 'video')));
  const alive = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    setOpened(undefined);
    if (!selected) return;
    const request = new AbortController();
    let current: Preview | undefined;
    void prepare(host, selected, request.signal).then(result => {
      if (request.signal.aborted) { result.release(); return; }
      current = result;
      setOpened({ id: selected, preview: result });
    }, reason => {
      if (!request.signal.aborted) setOpened({ id: selected, error: reason instanceof Error ? reason.message : 'Choose another file.' });
    });
    return () => { request.abort(); current?.release(); };
  }, [selected, host]);

  function select(id: string) {
    history.record(id);
    onChange(id);
  }
  async function pick(media?: Media) {
    if (!media) return;
    try {
      if (!alive.current) return;
      setSaving(true);
      if (media.kind === 'video' && media.blob.type.split(';')[0] !== 'video/mp4') throw Error('Choose an MP4 or export one from the editing room first.');
      const record = await libraryReference(media, 'plugins/' + host.id);
      if (alive.current) select(record.id);
    } catch (reason) { report(reason); }
    finally { URL.revokeObjectURL(media.url); setSaving(false); }
  }
  async function sample() {
    setSaving(true);
    try {
      const response = await fetch(picture(link));
      if (!response.ok) throw Error('The example could not open. Choose your own picture instead.');
      await pick(toMedia(await response.blob(), host.name + ' example'));
    } catch (reason) { report(reason); }
    finally { setSaving(false); }
  }

  return <div className="plugin-grid">
    <section className="plugin-stage stack">
      <div className="row between wrap">
        <h2>{preview ? 'Transfer preview' : 'Choose your file'}</h2>
        <div className="row">
          <IconButton label="Undo selection" disabled={busy || !history.canUndo} onClick={history.undo}><Undo2 size={17} /></IconButton>
          <IconButton label="Redo selection" disabled={busy || !history.canRedo} onClick={history.redo}><Redo2 size={17} /></IconButton>
          {selected && <IconButton label="Clear selection" disabled={working || saving} onClick={() => select('')}><X size={17} /></IconButton>}
        </div>
      </div>
      <div className="plugin-preview" data-tiles={host.id === 'minecraft' || host.id === 'roblox'}>
        {saving || preparing ? <p className="row" role="status"><Spinner />{saving ? 'Saving to Library' : 'Preparing preview'}</p>
          : error ? <p className="bad-text" role="alert">{error}</p>
          : preview ? preview.input.kind === 'image' ? <img src={preview.url} alt={host.name + ' transfer preview'} />
            : <video src={preview.url} controls playsInline />
          : <button type="button" disabled={busy} onClick={() => void sample()}>
            <img src={picture(link)} alt="" /><span className="btn btn-white">Use this example</span>
          </button>}
      </div>
      {preview && <div className="row between wrap">
        <p className="dim small">{preview.input.width} × {preview.input.height} {host.id === 'minecraft' ? 'blocks' : host.id === 'roblox' ? 'tiles' : 'px'}
          {preview.input.kind === 'video' ? ' · MP4 with original tracks and metadata' : ' · PNG'}</p>
        <Button tone="lime" disabled={busy} onClick={() => download(preview)}><Download size={16} />Download for {host.name}</Button>
      </div>}
      {!busy && <div className="row wrap">
        <MediaButton accept="image" label="Choose a picture" onPick={([media]) => void pick(media)}><ImagePlus size={16} />Choose picture</MediaButton>
        {host.id === 'photoshop' && <SelectLayer pick={(blob, name) => void pick(toMedia(blob, name))} />}
        {host.video && <MediaButton accept="video" label="Choose an MP4" onPick={([media]) => void pick(media)}><Video size={16} />Choose MP4</MediaButton>}
        {fromChat.length > 0 && <select className="input" value="" aria-label="Choose a result from Agent chat" onChange={e => select(e.target.value)}>
          <option disabled value="">Choose from Agent chat</option>
          {fromChat.map(c => <option key={c.id} value={c.id}>
            {c.kind} · {(c.title || c.prompt || c.modelName).slice(0, 64)} · {new Date(c.createdAt).toLocaleString()}
          </option>)}
        </select>}
        {preview?.input.kind === 'image' && <a className="btn btn-soft" href={designLink(host.id, selected)}>Design with this picture</a>}
        {preview && <EditLinks id={selected} preview={preview} />}
      </div>}
      {preview && <p className="dim small">{link.about}. Unzip the download and follow the steps below.</p>}
      {error && <div className="row wrap">
        <a className="chip" href={to('assets', { open: selected })}>Open Library</a>
        {creations.find(selected)?.kind === 'video' && <a className="chip" href={to('editor', { add: selected })}>Open in editing room</a>}
      </div>}
    </section>
    <div hidden={!!(selected && !preview) || saving}>
      <Compose host={host} prompt={prompt} setPrompt={setPrompt} preview={preview}
        select={select} working={working} setWorking={setWorking} />
    </div>
    {error && <aside className="plugin-compose"><p className="dim">Clear this file or choose another to continue.</p></aside>}
  </div>;
}

function EditLinks({ id, preview }: { id: string; preview: Preview }) {
  const kind = preview.input.kind;
  return <details className="plugin-edits">
    <summary>More edits</summary>
    <div className="row wrap">
      {kind === 'image' ? <>
        <a className="chip" href={to('image-editing', { use: id })}>Draw to edit</a>
        <a className="chip" href={to('image-editing', { use: id, tool: 'relight' })}>Relight</a>
        <a className="chip" href={to('layers', { use: id })}>Cut out</a>
      </> : <a className="chip" href={to('editor', { add: id })}>Editing room</a>}
      <a className="chip" href={to('upscale', { use: id, kind })}>Upscale</a>
      <a className="chip" href={to('reframe', { use: id })}>Reframe</a>
    </div>
    <p className="small dim">After editing, open the result in Library and choose Open with a plugin.</p>
  </details>;
}
