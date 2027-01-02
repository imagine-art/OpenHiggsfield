import { edits, editSources, exportBundle, exportEditBundle, readBundle, projects, projectSources, readEditBundle } from '@openhiggsfield/studio-core';
import { Button, LinkButton, toast } from '@openhiggsfield/ui';
import { Copy, Download, Link2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useLive } from '../../kit/live.ts';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { IncludedFiles, type FileReview } from '../../kit/included-files.tsx';
import { save } from '../../kit/media.ts';
import { go } from '../../kit/router.ts';
import { PrivateLinks } from './private-links.tsx';
import { creditOf } from './credit.ts';
import { readRemix, remixLink } from './remix.ts';

const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's');

export function Share({ incoming, editId }: { incoming: string | null; editId?: string | null }) {
  const allEdits = useLive(edits.items);
  const timelines = allEdits.filter(edit => !edit.room);
  const workspace = allEdits.find(edit => edit.id === editId && edit.room);
  const [selectedEdit, setEdit] = useState(editId ?? '');
  const edit = workspace ? undefined : timelines.find(e => e.id === selectedEdit) ?? timelines[0];
  const [pending, review] = useState<Awaited<ReturnType<typeof readEditBundle>>>();
  const [film, reviewFilm] = useState<Awaited<ReturnType<typeof readBundle>>>();
  const list = useLive(projects.items);
  const [selection, select] = useState('');
  const project = list.find(p => p.id === selection) ?? list[0];
  const [by, setBy] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [included, check] = useState<FileReview>();
  const file = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => {
    if (incoming === null) return;
    try { return readRemix(incoming); } catch { return; }
  }, [incoming]);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await task(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not open this project.'); }
    finally { setBusy(false); }
  }

  function open(input: File | string) {
    void run(async () => {
      review(undefined);
      reviewFilm(undefined);
      if (typeof input !== 'string') {
        if (/\.ohfedit$/i.test(input.name) || await input.slice(0, 8).text() === 'OHFEDIT1')
          review(await readEditBundle(input, inspectSharedMedia));
        else reviewFilm(await readBundle(await input.text(), inspectSharedMedia));
        return;
      }
      const copy = readRemix(input);
      copy.title = 'Remix of ' + (copy.title || 'Untitled');
      await projects.save(copy);
      go('cinema/' + copy.id);
    });
  }

  return <section className="panel stack com-share" aria-label="Project sharing">
    {incoming !== null && <div className="stack com-preview">
      {preview ? <>
        <h2>{preview.title || 'Untitled'}</h2>
        {creditOf(preview.extras.communityCredit) && <p>Credit supplied with this link · {creditOf(preview.extras.communityCredit)}</p>}
        <p className="dim">Shared storyboard · {count(preview.shots.length,'shot')} · {preview.aspect}</p>
        <ol>{preview.shots.map(s => <li key={s.id}><strong>{s.title}</strong> · {s.durationSec}s <span className="dim">{s.action}</span></li>)}</ol>
        <div className="row wrap">
          <Button tone="lime" disabled={busy} onClick={() => open(incoming)}>Remix in Cinema Studio</Button>
          <LinkButton href="#/community">Dismiss</LinkButton>
        </div>
      </> : <p role="alert">This remix link is invalid or incomplete. Ask the sender for the project file.</p>}
    </div>}
    <div className="row between wrap"><h2>Share your work</h2>
      <Button size="small" disabled={busy} onClick={() => file.current?.click()}><Upload size={14} />Open project file</Button>
      <input hidden ref={file} type="file" accept="application/json,.json,.ohfedit" aria-label="Open a Cinema or Editing Room file" onChange={e => {
        const chosen = e.target.files?.[0];
        e.target.value = '';
        if (chosen) open(chosen);
      }} />
    </div>
    {pending && <section className="com-preview stack" aria-label="Review edit" aria-live="polite">
      <h3>{pending.name || 'Untitled edit'} · {pending.aspect}</h3>
      <p>{count(pending.clips, 'picture clip')} · {count(pending.sounds, 'audio clip')} ·{pending.layers > 0 && <> {count(pending.layers, 'layer')} ·</>} {count(pending.titles, 'title')} · {count(pending.captions, 'caption')}</p>
      <p className="dim">This saves a new timeline and {count(pending.files, 'source file')} in this browser. Existing projects stay intact.</p>
      <div className="row wrap">
        <Button disabled={busy} tone="lime" onClick={() => void run(async () => {
          const imported = await pending.importCopy();
          go('editor/' + imported.id);
        })}>Remix in Editing Room</Button>
        <Button disabled={busy} onClick={() => review(undefined)}>Cancel import</Button>
      </div>
    </section>}
    {film && <section className="com-preview stack" aria-label="Review project" aria-live="polite">
      <h3>{film.title || 'Untitled film'} · {film.aspect}</h3>
      <p>{count(film.shots, 'shot')} · {count(film.files, 'source file')}</p>
      <p className="dim">This saves a new Cinema project in this browser. Existing projects stay intact.</p>
      <div className="row wrap">
        <Button disabled={busy} tone="lime" onClick={() => void run(async () => {
          const imported = await film.importCopy(true);
          go('cinema/' + imported.id);
        })}>Import Cinema project</Button>
        <Button disabled={busy} onClick={() => reviewFilm(undefined)}>Cancel import</Button>
      </div>
    </section>}
    {!pending && !film && <p className="small dim">Open a Cinema storyboard (.json) or an Editing Room timeline (.ohfedit).</p>}
    <PrivateLinks projects={list} />
    {workspace && <div className="com-preview stack">
      <p>Export the archive for {workspace.name || 'your project'} in Editing Room to include its tracks and source files.</p>
      <LinkButton href={'#/editor/' + encodeURIComponent(workspace.id)}>Open Editing Room</LinkButton>
    </div>}
    {edit && <div className="stack com-preview">
      <h3>Editing Room</h3>
      <p className="dim">Send an editable timeline with the complete source files, including any trimmed footage and muted audio. Share only media you have permission to send.</p>
      <div className="row wrap">
        <select className="input grow" aria-label="Timeline to share" disabled={busy} value={edit.id}
          onChange={e => { setEdit(e.target.value); setError(''); }}>
          {timelines.map(t => <option key={t.id} value={t.id}>{t.name || 'Untitled edit'} · {count(t.clips.length, 'clip')} · {t.aspect}</option>)}
        </select>
        <Button tone="lime" disabled={busy} onClick={() => void run(async () => {
          check({ files: await editSources(edit), async save() {
            const file = await exportEditBundle(edit);
            save(file, (edit.name.replace(/[^\p{L}\p{N} -]/gu, '').slice(0, 64) || 'timeline') + '.ohfedit');
          } });
        })}><Download size={15}/>Save editable timeline</Button>
      </div>
    </div>}
    {project ? <>
      <h3>Cinema Studio</h3>
      <p className="dim">Anyone with the link can read and remix a copy of your shots, cast details and camera settings. You cannot revoke that copy. Download a project file to include saved pictures and clips.</p>
      <div className="row wrap">
        <select className="input grow" aria-label="Project to share" disabled={busy} value={project.id}
          onChange={e => { select(e.target.value); setLink(''); setError(''); }}>
          {list.map(p => <option key={p.id} value={p.id}>{p.title || 'Untitled'} · {count(p.shots.length,'shot')}</option>)}
        </select>
      </div>
      {creditOf(project.extras.communityCredit) && <p>Original credit · {creditOf(project.extras.communityCredit)}</p>}
      <div className="row wrap">
        <input aria-label="Credit on remix link" placeholder="Your name on the link (optional)" className="input grow" maxLength={64}
          value={by} onChange={e => { setBy(e.target.value); setLink(''); }}/>
        <Button tone="lime" disabled={busy} onClick={() => void run(async () => setLink(remixLink(project, location.href, by)))}>
          <Link2 size={15} />Create remix link
        </Button>
        <Button disabled={busy} onClick={() => void run(async () => {
          check({ files: await projectSources(project), async save() {
            const { file, missing } = await exportBundle(project);
            if (missing) throw Error('A source file is missing. Restore or replace it before sharing.');
            save(file, (project.title.replace(/[^\p{L}\p{N} -]/gu, '').slice(0, 64) || 'film') + '.openhiggsfield.json');
          } });
        })}><Download size={15} />Download with media</Button>
      </div>
      {link && <>
        <div className="row wrap">
          <input className="input grow" aria-label="Remix link" value={link} readOnly onFocus={e => e.target.select()} />
          <Button onClick={async () => {
            try { await navigator.clipboard.writeText(link); toast('Remix link copied'); }
            catch { setError('Select the link and copy it manually.'); }
          }}><Copy size={15} />Copy link</Button>
        </div>
        {['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && <p className="dim small">This link points to your local server. Send the project file to someone on another computer.</p>}
      </>}
    </> : !edit && <div className="row between wrap"><p className="dim">Open an example below or start a film to share it here.</p><LinkButton href="#/cinema">Cinema Studio</LinkButton></div>}
    {error && <p role="alert">{error}</p>}
    {included && <IncludedFiles review={included} onClose={() => check(undefined)} />}
  </section>;
}
