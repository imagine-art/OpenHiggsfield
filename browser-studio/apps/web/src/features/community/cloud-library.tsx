import { creations, edits, flows, projects } from '@openhiggsfield/studio-core';
import { Button, LinkButton, SearchBox, Segments, Spinner } from '@openhiggsfield/ui';
import { Cloud, CloudDownload, CloudUpload, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCommunityHost } from '../../kit/community-host.ts';
import { useKept, useLive } from '../../kit/live.ts';
import { archiveCopy, deviceCopies, kinds, type Copy, type DeviceCopy, type DeviceLink } from './cloud-copies.ts';
import { cloudError, cloudTransport, type CloudItem, type CloudTransport } from './cloud-transport.ts';
import './cloud-library.css';

const tabs = [['cloud', 'In the cloud'], ['device', 'On this device']] as const;
const size = (bytes: number) => bytes < 1024 * 1024 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB';

export function CloudLibrary() {
  const { pb, account } = useCommunityHost();
  const user = account?.id;
  const api = useMemo(() => pb && user ? cloudTransport(pb, user) : undefined, [pb, user]);
  return api ? <LibraryPanel key={api.key} api={api} /> :
    <section className="panel com-sync row wrap between">
      <div><h2>Private cloud library</h2>
        <p className="dim">Sign in to save selected files and projects and open them on another device.</p></div>
      <LinkButton href="#/community/cloud">Sign in to sync</LinkButton>
    </section>;
}

function LibraryPanel({ api }: { api: CloudTransport }) {
  const media = useLive(creations.items);
  const films = useLive(projects.items);
  const timelines = useLive(edits.items);
  const canvases = useLive(flows.items);
  const device = useMemo(() => deviceCopies(media, films, timelines, canvases), [media, films, timelines, canvases]);
  const [links, link] = useKept<Record<string, DeviceLink>>(api.key, {});
  const [rows, show] = useState<CloudItem[]>();
  const [tab, choose] = useState<'cloud' | 'device'>('cloud');
  const [search, find] = useState('');
  const [selected, select] = useState<string[]>([]);
  const [archive, pick] = useState<File>();
  const [deleting, confirm] = useState('');
  const [revision, reload] = useState(0);
  const [readError, failed] = useState('');
  const [syncError, report] = useState('');
  const [manual, fallback] = useState(false);
  const [message, tell] = useState('');
  const [busy, wait] = useState(false);
  const transfer = useRef<AbortController | null>(null);
  const refresh = () => reload(n => n + 1);

  useEffect(() => {
    const stop = api.watch(refresh, () => fallback(true));
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      stop();
      transfer.current?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [api]);
  useEffect(() => {
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      void api.list(request.signal).then(items => {
        if (!request.signal.aborted) { show(items); failed(''); }
      }, error => {
        if (!request.signal.aborted) failed(cloudError(error));
      });
    }, 120);
    return () => { clearTimeout(timer); request.abort(); };
  }, [api, revision]);

  const byId = new Map(device.map(item => [item.id, item]));
  const local = (row: CloudItem) => byId.get(links[row.id]?.id ?? '');
  const same = (row: CloudItem, item: DeviceCopy) =>
    links[row.id]?.version === item.version && item.kind === row.kind && item.details === row.details;
  const saved = new Set(rows?.flatMap(row => {
    const item = local(row);
    return item && same(row, item) ? [item.id] : [];
  }));
  const matches = (item: Copy) => [item.title, kinds[item.kind], item.details].join(' ').toLowerCase().includes(search.trim().toLowerCase());
  const remote = rows?.filter(matches) ?? [];
  const missing = remote.filter(row => row.kind !== 'archive' && !local(row));
  const available = device.filter(matches);
  const uploads = available.filter(item => selected.includes(item.id) && !saved.has(item.id));

  async function run<T extends Copy>(verb: string, items: T[], action: (item: T, signal: AbortSignal) => Promise<void>) {
    if (transfer.current || !items.length) return;
    const controller = new AbortController();
    transfer.current = controller;
    wait(true); report(''); confirm('');
    let completed = 0;
    try {
      for (const item of items) {
        controller.signal.throwIfAborted();
        tell(verb + ' ' + (completed + 1) + ' of ' + items.length + ' · ' + item.title);
        await action(item, controller.signal);
        completed++;
      }
      tell(verb === 'Downloading' && items[0]?.kind === 'archive' ? 'Download started. Open the archive in Editing Room.' :
        completed + (completed === 1 ? ' version' : ' versions') + (verb === 'Removing' ? ' removed from the cloud.' : ' synced.'));
      if (verb === 'Uploading') { find(''); pick(undefined); select([]); }
      choose('cloud');
    } catch (error) {
      tell((controller.signal.aborted ? 'Stopped. ' : '') + completed + ' of ' + items.length + ' completed.');
      if (!controller.signal.aborted) report((items[completed]?.title || 'Sync') + ' · ' + cloudError(error));
    } finally {
      transfer.current = null;
      wait(false);
      refresh();
    }
  }
  const upload = () => run('Uploading', uploads, async (item, signal) => {
    const row = await api.upload(item, signal);
    link(old => ({ ...old, [row.id]: { id: item.id, version: item.version } }));
    select(ids => ids.filter(id => id !== item.id));
  });
  const uploadArchive = (file: File) => run('Uploading', [archiveCopy(file)], async (item, signal) => {
    await api.upload(item, signal);
  });
  const download = (items: CloudItem[]) => run('Downloading', items, async (row, signal) => {
    const copy = await api.restore(row, signal);
    if (copy) link(old => ({ ...old, [row.id]: copy }));
  });
  const remove = (item: CloudItem) => run('Removing', [item], async (row, signal) => {
    await api.remove(row, signal);
    show(old => old?.filter(entry => entry.id !== row.id));
    link(old => { const next = { ...old }; delete next[row.id]; return next; });
  });

  return <section className="panel stack com-sync" aria-label="Private cloud library">
    <div className="row between wrap">
      <h2 className="row"><Cloud size={20}/>Private cloud library</h2>
      <Button size="small" disabled={busy} onClick={refresh}><RefreshCw size={14}/>Refresh</Button>
    </div>
    <p className="dim">Save a version on <strong>{api.host}</strong>, then sign in on another device to sync it. Each download makes a new local copy. Your server administrator can access cloud storage.</p>
    <div className="row wrap between">
      <div inert={busy}>
        <Segments label="Storage" value={tab} options={tabs} onChange={next => {
          if (next === tab) return;
          choose(next); find(''); confirm(''); select([]); pick(undefined);
        }}/>
      </div>
      <SearchBox label="Find files or projects" disabled={busy} value={search} onChange={term => { find(term); select([]); confirm(''); }} />
    </div>
    {readError && <p role="alert">{readError}</p>}
    {manual && <p className="small dim">Live updates are unavailable. Refresh to see changes from other devices.</p>}
    {syncError && <p role="alert">{syncError}</p>}
    {message && <div className="row wrap" role="status">
      {busy && <Spinner/>}<span className="grow">{message}</span>
      {busy && <Button size="small" onClick={() => transfer.current?.abort()}>Stop</Button>}
    </div>}
    {tab === 'device' ? <>
      <p className="small">Choose what to upload, up to 100 MB each. Files include prompts, notes and settings. Projects include full source media, even trimmed footage or muted audio.</p>
      <details>
        <summary>Transfer an Editing Room archive</summary>
        <p className="small dim">For a project saved in the new Editing Room, export its archive there and choose it here. Download the archive on another device and open it in Editing Room.</p>
        <div className="row wrap">
          <input aria-label="Editing Room archive" type="file" accept=".studio.zip,application/zip" disabled={busy}
            onChange={e => pick(e.target.files?.[0])} />
          {archive && <span>{size(archive.size)}</span>}
          {archive && <Button size="small" disabled={busy} onClick={() => void uploadArchive(archive)}>Upload archive</Button>}
          <LinkButton size="small" href="#/editor">Editing Room</LinkButton>
        </div>
      </details>
      <div className="row wrap between">
        <Button size="small" disabled={busy || !available.some(item => !saved.has(item.id))}
          onClick={() => select(uploads.length ? [] : available.filter(item => !saved.has(item.id)).map(item => item.id))}>
          {uploads.length ? 'Clear selection' : 'Select all shown'}</Button>
        <Button tone="lime" disabled={busy || !uploads.length} onClick={() => void upload()}>
          <CloudUpload size={16}/>Upload selected ({uploads.length})</Button>
      </div>
      {!available.length && <p className="dim">{search ? 'No local matches.' : 'Import a file in Library or save a project first.'} <a href="#/assets"><u>Open Library</u></a></p>}
      <div className="cloud-list">{available.map(item => <label className="cloud-entry" key={item.id}>
        <input type="checkbox" disabled={busy || saved.has(item.id)} checked={selected.includes(item.id)}
          onChange={event => select(event.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))}/>
        <span className="grow"><strong>{item.title}</strong>
          <small>{kinds[item.kind]} · {new Date(item.version).toLocaleString()}{saved.has(item.id) && ' · Synced'}</small></span>
      </label>)}</div>
    </> : <>
      {!rows && !readError && <span role="status" className="row"><Spinner/>Checking your cloud library…</span>}
      {rows && !remote.length && <div className="row between wrap">
        <span className="dim">{search ? 'No cloud matches.' : 'Choose a file or project from this device to get started.'}</span>
        <Button tone="lime" size="small" onClick={() => { choose('device'); find(''); }}>Choose files</Button>
      </div>}
      {!!missing.length && <div className="row between wrap">
        <span className="small">{size(missing.reduce((total, item) => total + item.bytes, 0))} to download</span>
        <Button tone="lime" size="small" disabled={busy} onClick={() => void download(missing)}>
          <CloudDownload size={15}/>Sync {missing.length} new {missing.length === 1 ? 'copy' : 'copies'}</Button>
      </div>}
      <div className="cloud-list">{remote.map(row => {
        const item = local(row);
        const changed = item && !same(row, item);
        return <div className="cloud-entry" key={row.id}>
          <div className="grow"><strong>{row.title}</strong>
            <small>{kinds[row.kind]} · {size(row.bytes)} · {new Date(row.created).toLocaleString()}{changed && ' · Edited here'}</small></div>
          {deleting === row.id ? <div className="row wrap">
            <span>Delete from cloud on all devices? Local copies will stay.</span>
            <Button size="small" onClick={() => confirm('')}>Keep</Button>
            <Button size="small" disabled={busy} onClick={() => void remove(row)}>Delete from cloud</Button>
          </div> : <div className="row wrap">
            {item && <LinkButton size="small" href={item.href}>Open local copy</LinkButton>}
            {(!item || changed) && <Button size="small" disabled={busy} onClick={() => void download([row])}>
              {row.kind === 'archive' ? 'Download archive' : 'Save a copy'}
            </Button>}
            <Button size="small" tone="plain" disabled={busy} onClick={() => confirm(row.id)}>Remove</Button>
          </div>}
        </div>;
      })}</div>
    </>}
  </section>;
}
