import type { ModelSpec, Provider } from '@openhiggsfield/contracts';
import { addCreation, asset, creations, sources } from '@openhiggsfield/studio-core';
import { Button, Field, Segments } from '@openhiggsfield/ui';
import { Shuffle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { settle } from '../../kit/draft.ts';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { useLive } from '../../kit/live.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { checkMedia, type Media } from '../../kit/media.ts';
import { askForSource, isOn, modelLists, modelsOf, run, talkers } from '../../kit/studio.ts';
import { modelKey, usage } from '../../kit/usage.ts';
import { change, existingPair, fingerprint, insert, read, type Journal, type Round, type Side, type Track } from './ledger.ts';
import { direct } from './motion.ts';

const example = {
  image: 'A tiny lighthouse in a blue teacup, seen through a rain-streaked window',
  video: 'A paper sailboat follows a trail of lanterns through a misty canal',
  code: 'A little sun rises behind three hills and a flock of gold stars sweeps past',
};
type Selection = Pick<Media, 'name' | 'blob' | 'assetId'>;
function FileInput({ label, kind, value, update }: {
  label: string; kind: 'image' | 'video'; value?: Selection; update: (value?: Selection) => void;
}) {
  return <>
    <label className="arena-file">
      {value ? 'Change ' : 'Choose '}{label.toLowerCase()}
      <input aria-label={label} type="file" accept={kind + '/*'} onChange={event => {
        const file = event.target.files?.[0];
        if (file) update({ blob: file, name: file.name });
        event.target.value = '';
      }}/>
    </label>
    <div className="row wrap">
      <MediaButton accept={kind} label={'Browse Library for ' + (label.startsWith('Reference') ? 'the reference' : 'file ' + label.at(-1))} onPick={([media]) => {
        if (!media) return;
        const { blob, name, assetId, url } = media;
        URL.revokeObjectURL(url);
        update({ blob, name, assetId });
      }}>Browse Library</MediaButton>
      {value && <><span className="small dim grow">{value.name}</span>
        <Button size="small" aria-label={'Remove ' + label.toLowerCase()} onClick={() => update()}>Remove</Button></>}
    </div>
  </>;
}
type Model = { name: string; maker: string; id: string; key: string; spec?: ModelSpec; host?: Provider };
function choices(track: Track, reference: boolean): Model[] {
  if (track === 'code') return talkers().flatMap(host => {
    const ids = [...new Set([...(modelLists.get()[host.id]?.text ?? []), sources.get()[host.id]?.chat, host.chatModel])];
    return ids.flatMap(id => id ? [{ id, key: host.id + '/' + id, name: id, maker: host.name, host }] : []);
  });
  return modelsOf(track).filter(m => !m.partial && isOn(m.provider) && m.promptKey &&
    !m.slots.end?.required && !m.slots.audio?.required && !m.slots.video?.required &&
    (reference ? !!(m.slots.start || m.slots.references) && !(m.slots.start?.required && m.slots.references?.required)
      : !m.slots.references?.required && !m.slots.start?.required))
    .map(spec => ({ id: spec.id, name: spec.name, key: spec.provider + '/' + spec.id, maker: spec.maker, spec }));
}
async function make(model: Model, brief: string, reference: Selection | undefined, signal: AbortSignal, progress: (s: string) => void): Promise<Side> {
  const estimateMicros = usage.get().rates[modelKey(model.host?.id ?? model.spec!.provider, model.id)];
  let started: number;
  let script: string | undefined;
  let result;
  if (model.host) {
    progress('Writing animation');
    const pending = direct(model.host, model.id, brief, signal, n => progress('Rendering ' + Math.round(n * 100) + '%'));
    started = performance.now();
    const animation = await pending;
    script = animation.script;
    result = await addCreation(animation.blob, { from: 'arena/code-to-video', model: model.id, modelName: model.name, provider: model.host.id, prompt: brief, kind: 'video' });
  } else {
    const m = model.spec!;
    progress('Waiting for a result');
    const input = reference;
    const pending = run({ model: m, prompt: brief,
      ...(m.aspect && { aspect: settle('16:9', m.aspect) }),
      ...(m.duration && { duration: settle('5', m.duration) }),
      ...(m.resolution && { resolution: settle('', m.resolution) }),
      ...(input && (m.slots.start && !m.slots.references?.required ? { start: input } : { references: [input] })),
      extras: Object.fromEntries(m.extras.map(e => [e.key, settle('', e)])),
    }, 'arena', { signal, onStatus: progress });
    started = performance.now();
    result = await pending;
  }
  const waitMs = performance.now() - started;
  signal.throwIfAborted();
  if (!result) throw Error('The comparison stopped. Check approval and the connected models, then try again.');
  if (result.status !== 'done') throw Error(result.error || 'A result failed. Open Library to review it.');
  const file = await asset(result.assetId);
  if (!file || !result.assetId) throw Error('A result is missing. Check your Library and try again.');
  return { name: model.name, maker: model.maker, key: model.key, asset: result.assetId, digest: await fingerprint(file), script,
    waitMs, estimateMicros };
}
export function Create({ track, repeat, source, onSaved }: {
  track: Track; repeat?: Round; source: string | null; onSaved: (value: Journal, id: string) => void;
}) {
  useLive(modelLists);
  useLive(sources);
  const [reference, attach] = useState<Selection>();
  const [mode, setMode] = useState<'prompt' | 'files'>(source === 'files' || repeat?.origin === 'files' ? 'files' : 'prompt');
  const [basis, setBasis] = useState<'prompt' | 'reference'>(repeat?.basis ?? 'prompt');
  const [brief, write] = useState(repeat?.brief ?? example[track]);
  const [labels, setLabels] = useState(['','']);
  const [models, select] = useState(() => repeat?.sides.map(s => s.key) ?? ['','']);
  const [files, choose] = useState<(Selection | undefined)[]>([undefined, undefined]);
  const [error, setError] = useState('');
  const [status, progress] = useState('');
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  const own = mode === 'files';
  const needsPicture = source === 'reference' && track !== 'code';
  const available = choices(track, needsPicture || !!reference);
  const first = available.find(m => m.key === models[0]) ?? available[0];
  const second = available.find(m => m.key === models[1] && m.key !== first?.key) ?? available.find(m => m.key !== first?.key);
  const pair = [first,second] as const;
  const ready = !!first && !!second;
  const kind = track === 'image' ? 'image' : 'video';
  async function compare() {
    if (task.current) return;
    const control = new AbortController();
    const { signal } = control;
    task.current = control;
    setError('');
    const prompt = brief.trim();
    try {
      if (!prompt) throw Error('Describe what you want to compare.');
      const sides: Side[] = [];
      if (own) {
        const [a,b] = files;
        if (!a || !b || [a,b].some(f => !f.blob.size || checkMedia(f.blob, f.name) !== kind)) throw Error('Choose two ' + kind + ' files.');
        const names = labels.map(label => label.trim());
        if (!names[0] || !names[1] || names[0].toLowerCase() === names[1].toLowerCase()) throw Error('Name the two different models that made your files.');
        progress('Reading your files');
        const hashes: string[] = [];
        for (const file of [a,b]) {
          signal.throwIfAborted();
          try { await inspectSharedMedia(file.blob); }
          catch { throw Error('Can’t open ' + file.name + '. Choose another file.'); }
          hashes.push(await fingerprint(file.blob));
        }
        if (hashes[0] === hashes[1]) throw Error('These files are identical. Choose another result.');
        const history = await read(track);
        signal.throwIfAborted();
        const existingRound = existingPair(history, hashes[0]!, hashes[1]!);
        if (existingRound) {
          onSaved(history, existingRound.id);
          return;
        }
        for (const [i, file] of [a,b].entries()) {
          signal.throwIfAborted();
          const name = names[i]!;
          const key = 'upload/' + name.toLowerCase();
          const existing = file.assetId && creations.items.get().find(c => c.assetId === file.assetId && c.kind === kind);
          const c = existing || await addCreation(file.blob, { kind, from: 'arena/' + track, model: key, modelName: name, prompt, provider: 'upload' });
          sides.push({ name, key, maker: 'Your file', asset: c.assetId!, digest: hashes[i]! });
        }
      } else {
        if (needsPicture && !reference) throw Error('Choose a reference picture to send with the brief.');
        if (!pair[0] || !pair[1] || pair[0].key === pair[1].key) throw Error('Select two different models.');
        if (reference) {
          if (checkMedia(reference.blob, reference.name) !== 'image') throw Error('Use a picture as the reference.');
          progress('Checking your reference');
          try { await inspectSharedMedia(reference.blob); }
          catch { throw Error('Can’t open this reference. Choose another picture.'); }
        }
        for (const model of [pair[0], pair[1]]) {
          signal.throwIfAborted();
          sides.push(await make(model, prompt, reference, signal, note => progress('Result ' + (sides.length + 1) + ' of 2 · ' + note)));
        }
      }
      signal.throwIfAborted();
      const referenceAsset = !own && reference ? reference.assetId ?? (await addCreation(reference.blob, {
        kind: 'image', from: 'arena/' + track, modelName: 'Your file', prompt: reference.name, provider: 'upload',
      })).assetId : undefined;
      signal.throwIfAborted();
      if (crypto.getRandomValues(new Uint8Array(1))[0]! % 2) sides.reverse();
      const round: Round = { id: crypto.randomUUID(), created: Date.now(), track, brief: prompt,
        origin: own ? 'files' : reference ? 'reference' : 'prompt', ...(own && { basis }), referenceAsset,
        sides: [sides[0]!,sides[1]!] };
      const journal = await change(track, old => insert(old, round));
      if (!signal.aborted) onSaved(journal, round.id);
    } catch (e) {
      setError(signal.aborted ? 'Stopped. Any finished results are in Library.' : (e as Error).message || 'Could not save this pair. Check browser storage and try again.');
    } finally { task.current = null; progress(''); }
  }
  return <section className="panel stack arena-create">
    {status ? <div className="row wrap between"><p role="status">{status}</p><Button onClick={() => task.current?.abort()}>Stop</Button></div> : <>
      <Segments label="Choose a pair" value={mode} options={[[ 'prompt', 'From a prompt' ], [ 'files', 'My files' ]]} onChange={v => { setMode(v); setError(''); }} />
      <Field label={own ? 'What was the brief?' : 'Give both models the same brief'}>
        <textarea className="input" maxLength={2000} rows={2} value={brief} onChange={e => write(e.target.value)} />
      </Field>
      {own ? <>
        <p className="dim">Add two {track === 'code' ? 'clips rendered from code' : kind === 'image' ? 'pictures' : 'clips'} from your Library or device. New files stay in your Library. The pair is shuffled before voting.</p>
        {track !== 'code' && <Field label="How were they made?"><select className="input" value={basis}
          onChange={e => setBasis(e.target.value === 'reference' ? 'reference' : 'prompt')}>
          <option value="prompt">From a prompt</option><option value="reference">From a picture</option>
        </select></Field>}
        <div className="arena-split">{[0,1].map(i => <div className="stack" key={i}>
          <Field label={'Model ' + (i + 1)}><input className="input" maxLength={80} value={labels[i]} onChange={e => setLabels(labels.with(i, e.target.value))} /></Field>
          <FileInput label={'Result ' + (i + 1)} kind={kind} value={files[i]} update={file => {
            choose(files.with(i, file));
            const saved = file?.assetId && creations.items.get().find(c => c.assetId === file.assetId);
            if (saved && !labels[i]) setLabels(labels.with(i, saved.modelName.slice(0, 80)));
          }}/>
        </div>)}</div>
      </> : <>
        {track !== 'code' && <FileInput label={needsPicture ? 'Reference picture' : 'Reference picture (optional)'} kind="image" value={reference} update={attach}/>}
        {reference && <p className="dim small">Your reference will stay in this browser for review with the pair. New pictures are saved in Library.</p>}
        {!reference && repeat?.referenceAsset && <Button size="small" onClick={async () => {
          const assetId = repeat.referenceAsset;
          const blob = await asset(assetId);
          if (!blob) { setError('The previous reference is missing. Choose a picture or restore it in Library.'); return; }
          attach({ name: 'Previous reference', assetId, blob });
          setError('');
        }}>Use previous reference</Button>}
        {track === 'code' && <p className="dim">Two text models write animation instructions. Your browser renders each as a five-second clip. You can download the code after voting.</p>}
        {ready ? <>
          <div className="arena-split">{[0,1].map(i => <Field key={i} label={'Model ' + (i + 1)}>
            <select className="input" value={pair[i]?.key} onChange={e => {
              const key = e.target.value;
              const next = pair.map(m => m?.key ?? '');
              if (next[1 - i] === key) next[1 - i] = next[i]!;
              select(next.with(i, key));
            }}>{available.map(m => <option key={m.key} value={m.key}>{m.name} · {m.maker || m.spec?.provider}</option>)}</select>
          </Field>)}</div>
          <p className="dim">Two requests, one at a time. Your provider may charge for each. You’ll review paid requests before sending.</p>
        </> : <p className="dim">Connect two {track === 'code' ? 'text models' : kind + ' models'}{reference || needsPicture ? ' that take a picture' : ''} or use your own files. Online models may need your key.</p>}
      </>}
      {own || ready ? <Button tone="lime" size="big" onClick={() => void compare()}><Shuffle size={16}/> Compare</Button> :
        <Button tone="lime" onClick={() => askForSource('Choose a source with two ' + (track === 'code' ? 'text' : kind) + ' models.')}>Connect models</Button>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
