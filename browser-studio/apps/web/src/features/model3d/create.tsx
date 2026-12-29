import { Button, Field, Segments, Spinner } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { MediaSlot } from '../../kit/media-pick.tsx';
import { fromCreation, save, type Media } from '../../kit/media.ts';
import { approve } from '../../kit/usage.ts';
import { cloud, ready, reconstruct, views, type Angle } from './generate.ts';
import type { Source } from './project.ts';

const jobKey = 'studio-tripo-job-v1';
const pending = () => { try { return sessionStorage.getItem(jobKey) ?? ''; } catch { return ''; } };
const sample = 'A tiny ceramic lighthouse with a striped tower and an oval teal door';
type Method = 'relief' | 'local' | 'cloud';

export function Create({ use, replace, lock }: {
  use: string | null; replace: (source: Source) => void; lock: (busy: boolean) => void;
}) {
  const [method, setMethod] = useState<Method>('relief');
  const [photos, setPhotos] = useState<Partial<Record<Angle, Media>>>({});
  const [prompt, setPrompt] = useState(sample);
  const [kind, setKind] = useState<'text' | 'photo' | 'multi'>('photo');
  const [detail, setDetail] = useState('128');
  const [textured, setTextured] = useState(true);
  const [faces, setFaces] = useState('20000');
  const [key, setKey] = useState('');
  const [id, setId] = useState(pending);
  const [checked, setChecked] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [original, setOriginal] = useState<Blob>();
  const controller = useRef<AbortController>(undefined);
  const owned = useRef(new Set<string>());
  const local = method === 'local', paid = method === 'cloud';
  const multi = paid && kind === 'multi', text = paid && kind === 'text';
  const valid = text ? !!prompt.trim() : !!photos.front && (!multi || views.slice(1).some(view => photos[view]));

  function choose(view: Angle, image?: Media) {
    if (image) owned.current.add(image.url);
    const prior = photos[view];
    if (prior) { URL.revokeObjectURL(prior.url); owned.current.delete(prior.url); }
    setPhotos(current => ({ ...current, [view]: image }));
  }
  useEffect(() => {
    let mounted = true;
    if (use) void fromCreation(use).then(image => {
      if (!mounted || image?.kind !== 'image') {
        if (image) URL.revokeObjectURL(image.url);
        if (mounted) setError('That picture is missing. Choose one from your library.');
      } else choose('front', image);
    }).catch(() => { if (mounted) setError('Choose the picture again from your library.'); });
    return () => { mounted = false; };
  }, [use]);
  useEffect(() => () => {
    controller.current?.abort();
    for (const url of owned.current) URL.revokeObjectURL(url);
  }, []);
  function remember(next: string) {
    setId(next);
    try {
      if (next) sessionStorage.setItem(jobKey, next);
      else sessionStorage.removeItem(jobKey);
    } catch { /* Still resumable while this editor is open. */ }
  }
  async function run() {
    if (controller.current) return;
    setError('');
    if (method === 'relief' && photos.front) {
      const { name, blob } = photos.front;
      replace({ type: 'relief', photo: { name, blob } });
      return;
    }
    const input = text ? {} : multi ? photos : { front: photos.front };
    if (paid && !id && !approve('Tripo', '3D H3.1', 1, [
      text ? prompt : (Object.entries(input) as [string, Media | undefined][]).filter(([, photo]) => !!photo).map(([view, photo]) => view + ' · ' + photo!.name).join('\n'),
      faces + ' triangle target · ' + (textured ? 'with texture' : 'plain geometry'),
    ].join('\n'))) return;
    const control = new AbortController();
    controller.current = control;
    const { signal } = control;
    setStatus('Checking setup');
    lock(true);
    const report = (line: string) => { if (!signal.aborted) setStatus(line); };
    try {
      if (local && !checked) { await ready(signal); setChecked(true); return; }
      const blob = local ? await reconstruct(photos.front!, detail, signal, report) :
        await cloud(key, { prompt: text ? prompt : undefined, photos: input, textured, faceLimit: Number(faces), resume: id }, signal, report, remember);
      signal.throwIfAborted();
      setOriginal(blob);
      if (paid) remember('');
      const origin = local ? 'TripoSR' : 'Tripo';
      replace({ type: 'object', mesh: { name: origin + ' object', blob }, origin });
    } catch (e) {
      setError(signal.aborted ? (paid ? 'Stopped waiting. A submitted job may still incur a charge.' : 'Stopped the local job.') :
        e instanceof TypeError ? 'The local studio did not answer. Check setup and try again.' : (e as Error).message);
      if (local) setChecked(false);
    } finally {
      controller.current = undefined;
      setStatus('');
      lock(false);
    }
  }

  return <div className="stack">
    <fieldset className="stack mesh-source" disabled={!!status}>
      <Field label="Make a new shape">
        <select className="input" value={method} onChange={e => {
          const next = e.target.value as Method;
          setMethod(next); setError(''); if (next !== 'cloud') setKey('');
        }}>
          <option value="relief">Photo relief · free</option>
          <option value="local">Full object · local TripoSR</option>
          <option value="cloud">Tripo · your key, paid</option>
        </select>
      </Field>
      {method === 'relief' && <p className="dim small">Raise the bright areas of a photo into a textured surface. Runs in this browser.</p>}
      {paid && <>
        <p className="dim small">Tripo charges your account and receives the selected pictures or description. The key stays in memory until you leave this tool.</p>
        <Field label="Your Tripo key">
          <input className="input" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} />
        </Field>
        <div className="row between">
          <a className="mesh-link" href="https://platform.tripo3d.ai/" target="_blank" rel="noreferrer">Open Tripo setup</a>
          {key && <Button tone="plain" size="small" onClick={() => setKey('')}>Forget key</Button>}
        </div>
        {!!id && <>
          <p className="dim small">A submitted job can be collected without a second order. Forgetting it does not stop Tripo.</p>
          <Button tone="line" onClick={() => remember('')}>Forget job reference</Button>
        </>}
        {!id && <Segments label="Build from" value={kind} options={[['photo', 'Photo'], ['multi', 'Views'], ['text', 'Words']]} onChange={setKind} />}
      </>}
      {local && <>
        <p className="dim small">TripoSR needs a local installation. Use one centered object with a transparent or plain gray background.</p>
        <details className="mesh-setup">
          <summary>Advanced · TripoSR setup</summary>
          <p>Open the local studio with the <a className="mesh-link" href="https://github.com/VAST-AI-Research/TripoSR" target="_blank" rel="noreferrer">TripoSR environment</a> installed. Set TRIPOSR_DIR to its full directory and TRIPOSR_WEIGHTS to the folder containing the <a className="mesh-link" href="https://huggingface.co/stabilityai/TripoSR/tree/main" target="_blank" rel="noreferrer">model files</a> (config.yaml and model.ckpt).</p>
          <p>Set TRIPOSR_PYTHON to the environment’s Python executable. Cache the image encoder’s config.json from facebook/dino-vitb16 in that environment before starting the studio. The helper works offline.</p>
        </details>
        {checked && <Field label="Surface detail">
          <select className="input" value={detail} onChange={e => setDetail(e.target.value)}>
            <option value="128">Fast</option><option value="192">Balanced</option><option value="256">Fine</option>
          </select>
        </Field>}
      </>}
      {!(paid && id) && (text ? <Field label="Describe your object">
        <textarea className="input" value={prompt} onChange={e => setPrompt(e.target.value)} />
      </Field> : <div className={multi ? 'mesh-views' : undefined}>
        {views.slice(0, multi ? 4 : 1).map(view => <MediaSlot key={view} accept="image"
          value={photos[view]} onChange={photo => choose(view, photo)}
          label={multi ? view[0]!.toUpperCase() + view.slice(1) : 'Choose a picture'} />)}
      </div>)}
      {multi && !id && <p className="dim small">Choose the front view and at least one other angle.</p>}
      {paid && !id && <>
        <Field label="Surface detail">
          <select className="input" value={faces} onChange={e => setFaces(e.target.value)}>
            <option value="5000">Light</option><option value="20000">Balanced</option><option value="100000">Fine</option>
          </select>
        </Field>
        <label className="row"><input type="checkbox" checked={textured} onChange={e => setTextured(e.target.checked)} />Generate the texture too</label>
      </>}
      {!status && <Button tone="lime" wide disabled={!(local && !checked) && ((paid && !key.trim()) || (!(paid && id) && !valid))} onClick={() => void run()}>
        {local && !checked ? 'Check local setup' : paid ? (id ? 'Resume job' : 'Review paid request') : local ? 'Build object' : 'Make relief'}
      </Button>}
    </fieldset>
    {status && <><p role="status" className="row"><Spinner />{status}</p>
      <Button onClick={() => controller.current?.abort()}>{paid ? 'Stop waiting' : 'Cancel'}</Button></>}
    {error && <p className="mesh-error" role="alert">{error}</p>}
    {original && <Button onClick={() => save(original, 'original.glb')}>Download original object</Button>}
  </div>;
}
