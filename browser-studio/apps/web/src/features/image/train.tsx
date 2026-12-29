import type { JobHandle, ProviderContext } from '@openhiggsfield/contracts';
import { trainIdentity, resumeIdentity, portrait, collectPortrait, trainingOptions, turboBase, type IdentitySettings } from '@openhiggsfield/providers';
import { addCreation, sources } from '@openhiggsfield/studio-core';
import { Button, Dialog, Field } from '@openhiggsfield/ui';
import { get, update } from 'idb-keyval';
import { useEffect, useRef, useState } from 'react';
import { useAsset, useLive } from '../../kit/live.ts';
import { isOn, contextOf, askForSource } from '../../kit/studio.ts';
import { portraitArchive, preparePortraits } from './identity-data.ts';

interface RecordEntry extends IdentitySettings {
  id: string; acceptedAt: number; server?: string; job?: JobHandle; path?: string; photo?: string;
  problem?: string; pending?: { handle: JobHandle; scene: string };
}
const store = 'openhiggsfield.identities.v1';
const example = 'standing by a rain-streaked window, soft afternoon light';
function Thumbnail({ file }: { file: File }) {
  const [url, set] = useState('');
  useEffect(() => { const href = URL.createObjectURL(file); set(href); return () => URL.revokeObjectURL(href); }, [file]);
  return url ? <img src={url} alt={file.name} width="66" height="66" style={{ objectFit: 'cover', borderRadius: 6 }}/> : null;
}

export function Trainer({ startOpen = false }: { startOpen?: boolean }) {
  const [open, show] = useState(startOpen);
  const [choices, models] = useState<string[]>([]);
  const [checkpoint, choose] = useState('');
  const [family, confirmFamily] = useState<'sd15' | 'sdxl' | ''>('');
  const [files, pick] = useState<File[]>([]);
  const [prepared, prepare] = useState<File[]>([]);
  const [name, rename] = useState('');
  const [caption, describe] = useState('');
  const [steps, count] = useState(300);
  const [service, select] = useState<IdentitySettings['provider']>('comfyui');
  const [status, tell] = useState('');
  const [consent, allow] = useState(false);
  const [history, list] = useState<RecordEntry[]>([]);
  const [selected, change] = useState('');
  const [scene, write] = useState(example);
  const [strength, tune] = useState(0.9);
  const [busy, wait] = useState(false);
  const control = useRef<AbortController | undefined>(undefined);
  const item = history.find(entry => entry.id === selected);
  const result = useAsset(item?.photo);
  const provider = item?.provider ?? service;
  const local = provider === 'comfyui';
  useLive(sources);
  const connected = isOn(provider);
  const source = local ? 'ComfyUI' : 'fal';
  const server = local ? contextOf('comfyui').url : undefined;
  const inspected = useRef('');
  useEffect(() => { if (startOpen) show(true); }, [startOpen]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    void get<RecordEntry[]>(store).then(rows => { if (active && rows) list(rows); })
      .catch(() => tell('Enable storage to keep your training jobs in this browser.'));
    return () => { active = false; };
  }, [open]);
  useEffect(() => { allow(false); }, [server, service, files, caption, name, checkpoint, steps, family]);
  async function remember(entry: RecordEntry) {
    const replace = (old: RecordEntry[] = []) => [entry, ...old.filter(row => row.id !== entry.id)];
    list(replace); change(entry.id);
    await update<RecordEntry[]>(store, old => replace(old));
  }
  async function run(action: (c: ProviderContext) => Promise<void>) {
    if (control.current) return;
    const task = new AbortController();
    control.current = task; wait(true); tell('');
    try {
      if (item?.server && item.server !== server) throw Error('Reconnect the original training server under Sources.');
      await action({ ...contextOf(provider), onStatus: tell, signal: task.signal });
    } catch (e) {
      tell((e as Error).name === 'AbortError' ? 'Stopped. Check the queue before starting again.' : (e as Error).message);
    } finally { control.current = undefined; wait(false); }
  }
  async function train(c: ProviderContext) {
    if (!connected || !consent || !prepared.length || (local && inspected.current !== server)) throw Error('Check the source, pictures and permission again.');
    const row: RecordEntry = {
      id: crypto.randomUUID(), acceptedAt: Date.now(), provider, server,
      name: name.trim(), caption: caption.trim(), steps, checkpoint: local ? checkpoint : turboBase,
    };
    tell('Preparing portraits');
    const archive = local ? undefined : await portraitArchive(prepared);
    c.signal?.throwIfAborted();
    let storageError = false;
    try {
      const path = await trainIdentity({ ...c, onAccepted: job => {
        row.job = job;
        void remember({ ...row }).catch(() => { storageError = true; });
      } }, row, { authorized: consent, files: prepared, archive, family: family || undefined });
      await remember({ ...row, path, job: undefined });
      prepare([]); pick([]); allow(false);
      tell('Identity saved. Make a picture to check the result.');
    } catch (e) {
      if (row.job) await remember({ ...row, problem: (e as Error).message }).catch(() => { storageError = true; });
      if (storageError) throw Error('This browser could not save the training job. Free space and check the source history before retrying.');
      throw e;
    }
  }
  async function collect(c: ProviderContext) {
    if (!item?.job) return;
    const path = await resumeIdentity(c, item, item.job);
    await remember({ ...item, path, problem: undefined, job: undefined });
    tell('Identity saved in this browser.');
  }
  async function make(c: ProviderContext) {
    if (!item?.path) return;
    tell('Preparing your picture');
    const description = item.pending?.scene ?? scene;
    const blob = item.pending ? await collectPortrait(c, item.provider, item.pending.handle) :
      await portrait({ ...c, onAccepted: handle => {
        void remember({ ...item, pending: { handle, scene } }).catch(() => tell('Free some browser space to save your job.'));
      } }, { ...item, path: item.path }, scene, strength);
    const saved = await addCreation(blob, { kind: 'image', prompt: item.caption + ', ' + description, from: 'image',
      provider, model: local ? item.checkpoint : 'fal-ai/z-image/turbo/lora', modelName: item.name + ' · ' + source });
    await remember({ ...item, pending: undefined, photo: saved.assetId });
    tell('Picture saved in Library.');
  }
  return <>
    <Button onClick={() => show(true)}>Train a LoRA</Button>
    <Dialog open={open} onClose={() => show(false)} title="Train an identity" width={560}>
      <div className="stack">
        <p>Teach a model to recognize a person you have permission to use, then make new portraits of them.</p>
        <fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
          {history.length > 0 && <Field label="Your identities"><select className="input" value={selected}
            onChange={e => { change(e.target.value); tell(''); allow(false); }}>
            <option value="">Train a new identity</option>
            {history.map(row => <option key={row.id} value={row.id}>{row.name} · {row.provider} · {row.path ? 'Saved' : 'Check job'} · {new Date(row.acceptedAt).toLocaleString()}</option>)}
          </select></Field>}
          {!item && <Field label="Train with"><select className="input" value={service} onChange={e => {
            select(e.target.value as IdentitySettings['provider']); tell(''); count(300);
          }}><option value="comfyui">My training server · ComfyUI</option><option value="fal">Z-Image Turbo · fal · own key, paid</option></select></Field>}
          <p className="dim">{local ? 'Use a server with training support and a model you are licensed to use.' :
            'fal charges for each run. Training uploads your cropped pictures and caption. Review the request before sending.'}</p>
          {!connected && <Button onClick={() => { show(false); askForSource('Connect ' + source + ' to train or use an identity.'); }}>Connect {source}</Button>}
          {item ? <>
            <p>{item.caption} · {item.steps} steps</p>
            <details><summary>Advanced</summary><p style={{ overflowWrap: 'anywhere' }}>{item.checkpoint}</p>
              {local && item.path && <p style={{ overflowWrap: 'anywhere' }}>{item.path}</p>}
            </details>
            {!item.path ? <>
              <p>{item.problem || 'Training submitted. You can close this page and check again later.'}</p>
              <Button tone="lime" disabled={!connected} onClick={() => void run(collect)}>Check training job</Button>
            </> : <>
              {local ? <p className="dim">Copy the saved file from output/loras to models/loras on your server once. Keep the name unchanged. The original model is selected automatically.</p> :
                <a className="btn btn-line" target="_blank" rel="noreferrer" href={item.path}>Save model file before the fal link expires</a>}
              {item.pending ? <>
                <p>Submitted scene · {item.pending.scene}</p>
                <Button disabled={!connected} tone="lime" onClick={() => void run(make)}>Collect portrait</Button>
                <Button onClick={() => void run(async () => {
                  if (confirm('Forget this request? The server may still finish and charge for it.')) await remember({ ...item, pending: undefined });
                })}>Forget this request</Button>
              </> : <><Field label="Describe a scene"><textarea className="input" value={scene} onChange={e => write(e.target.value)} /></Field>
              <Field label={'Identity strength · ' + strength}><input type="range" min={0.1} max={1.5} step={0.1} value={strength} onChange={e => tune(+e.target.value)} /></Field>
              <Button tone="lime" disabled={!connected || !scene.trim()} onClick={() => void run(make)}>Make a portrait{local ? '' : ' · paid'}</Button></>}
              {result && <><img style={{ maxHeight: 320, maxWidth: '100%', objectFit: 'contain' }} src={result} alt={'Latest portrait of ' + item.name}/>
                <a href={result} download={item.name + '.png'} className="btn btn-line">Download portrait</a></>}
            </>}
            <Button tone="plain" onClick={() => void run(async () => {
              if (!confirm('Forget the saved job and model link in this browser? This keeps your pictures and server files.')) return;
              await update<RecordEntry[]>(store, old => (old ?? []).filter(row => row.id !== item.id));
              list(old => old.filter(row => row.id !== item.id)); change(''); tell('');
            })}>Forget in this browser</Button>
          </> : <>
            {local && connected && <>
              <Button onClick={() => void run(async c => {
                tell('Checking training support');
                const found = await trainingOptions(c);
                inspected.current = c.url;
                models(found); choose('');
                tell(found.length ? 'Choose an installed SD 1.5 or SDXL model.' : 'Install an SD 1.5 or SDXL model on your training server.');
              })}>Check training support</Button>
              {choices.length > 0 && inspected.current === server && <Field label="Base model · SD 1.5 or SDXL only"><select className="input" value={checkpoint} onChange={e => { choose(e.target.value); confirmFamily(''); }}>
                <option value="">Choose a model you can use</option>
                {choices.map(c => <option key={c}>{c}</option>)}
              </select></Field>}
              {checkpoint && <Field label="Confirm the model family"><select className="input" value={family}
                onChange={e => confirmFamily(e.target.value as typeof family)}>
                <option value="">Check the model’s download page</option>
                <option value="sd15">Stable Diffusion 1.5</option><option value="sdxl">Stable Diffusion XL base</option>
              </select></Field>}
            </>}
            <Field label="10 to 30 clear portraits from different angles"><input className="input" type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e => {
              const chosen = Array.from(e.target.files ?? []); pick(chosen); prepare([]); e.target.value = ''; tell('');
              if (chosen.length >= 10 && chosen.length <= 30) void run(async c => {
                prepare(await preparePortraits(chosen, c.signal!, tell)); tell('Check the center crops before training.');
              });
              else tell('Choose 10 to 30 different portraits together.');
            }} /></Field>
            {prepared.length > 0 && <div className="row wrap">{prepared.map(f => <Thumbnail key={f.name} file={f} />)}</div>}
            <Field label="Short name"><input className="input" value={name} maxLength={60} placeholder="sunlit-ceramics" onChange={e => rename(e.target.value)} /></Field>
            <Field label="Description with a unique name"><input className="input" value={caption} placeholder="RinT7, a person with short silver hair" onChange={e => describe(e.target.value)} /></Field>
            <Button size="small" onClick={() => { rename('RinT7'); describe('RinT7, a person with short silver hair'); }}>Use example description</Button>
            <details><summary>Advanced</summary><Field label="Training steps"><input className="input" type="number" min={local ? 10 : 100} max={2000} step={local ? 1 : 100} value={steps} onChange={e => count(Number(e.target.value))} /></Field></details>
            <label><input type="checkbox" checked={consent} onChange={e => allow(e.target.checked)} /> I have permission from the person pictured to send these photos to {source}, train their identity and make new pictures.</label>
            <Button tone="lime" disabled={!connected || !consent || !prepared.length || !name.trim() || !caption.trim() || (local && (!checkpoint || !family || inspected.current !== server))}
              onClick={() => void run(train)}>Train on {files.length} picture{files.length === 1 ? '' : 's'}{local ? '' : ' · paid'}</Button>
          </>}
        </fieldset>
        {busy && <Button onClick={() => control.current?.abort()}>Cancel</Button>}
        <p role="status">{status}</p>
      </div>
    </Dialog>
  </>;
}
