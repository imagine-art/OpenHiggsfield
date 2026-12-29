import { useEffect, useRef, useState } from 'react';
import { Button, LinkButton } from '@openhiggsfield/ui';
import { save } from '../media.ts';
import './modules.css';

interface ModuleProps {
  id: string;
  title: string;
  requirements: string;
  label?: string;
  files: Record<string, Blob>;
  options: Record<string, unknown>;
  disabled?: boolean;
  setupDisabled?: boolean;
  onBusy?: (busy: boolean) => void;
  onResult: (file: File) => Promise<void | string> | void;
}
interface State {
  ready: boolean;
  job?: string;
  stage?: string;
  error?: string;
  done?: boolean;
  count?: number;
}
const local = () => location.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const helper = () => 'http://127.0.0.1:' + (import.meta.env.VITE_HELPER_PORT || '4747');
async function call(id: string, action: string, signal: AbortSignal, body?: FormData) {
  if (!local()) throw Error('Open the studio on this computer to install or run this tool.');
  const base = location.port === '5187' ? helper() : '';
  let res: Response;
  try {
    res = await fetch(base + '/api/modules/' + id + '/' + action, { method: 'POST', body, signal });
  } catch {
    signal.throwIfAborted();
    throw Error('The studio helper is offline. Start the local studio and reconnect.');
  }
  if (!res.ok) {
    let reason: string | undefined;
    try { reason = (await res.json())?.error; } catch { reason = undefined; }
    throw Error(reason || 'The helper could not finish this step. Reconnect and try again.');
  }
  return res;
}
async function status(id: string, signal: AbortSignal, job = ''): Promise<State> {
  const res = await call(id, job ? 'status?job=' + job : 'status', AbortSignal.any([signal, AbortSignal.timeout(12000)]));
  if (!res.headers.get('content-type')?.includes('application/json')) throw Error('Start the local studio and reconnect.');
  return res.json();
}
interface Result { file: File; creationId?: string }
function Output({ file, creationId }: Result) {
  const [url, set] = useState('');
  useEffect(() => {
    const link = URL.createObjectURL(file);
    set(link);
    return () => URL.revokeObjectURL(link);
  }, [file]);
  return <div className="stack">
    {url && (file.type.startsWith('video/') ? <video controls playsInline src={url}/> : <audio controls src={url}/>)}
    <Button onClick={() => save(file, file.name)}>Download {file.name}</Button>
    {creationId && <div className="row wrap">
      <small>Saved in Library</small>
      <LinkButton href={'#/editor?add=' + encodeURIComponent(creationId)}>Edit on timeline</LinkButton>
    </div>}
  </div>;
}

export function ModuleRun({ id, title, requirements, options, files, disabled, setupDisabled, label,
  onBusy, onResult }: ModuleProps) {
  const [connected, connect] = useState<State>();
  const [stage, report] = useState('');
  const [error, fail] = useState('');
  const [results, show] = useState<Result[]>([]);
  const [revision, retry] = useState(0);
  const [saving, setSaving] = useState(false);
  const active = useRef<AbortController | null>(null);
  const busy = useRef(onBusy);
  busy.current = onBusy;
  useEffect(() => {
    const check = new AbortController();
    connect(undefined);
    fail('');
    status(id, check.signal).then(s => {
      if (!check.signal.aborted) { connect(s); fail(s.error ?? ''); }
    }).catch(e => { if (!check.signal.aborted) fail(e.message); });
    return () => {
      check.abort();
      active.current?.abort();
      active.current = null;
      busy.current?.(false);
    };
  }, [id, revision]);

  async function start(install: boolean) {
    if (active.current) return;
    const control = active.current = new AbortController();
    const { signal } = control;
    const job = crypto.randomUUID();
    const query = '?job=' + job;
    const cancel = () => void Promise.allSettled([call(id, 'cancel' + query, AbortSignal.timeout(5000))]);
    signal.addEventListener('abort', cancel, { once: true });
    onBusy?.(true);
    fail('');
    show([]);
    report(install ? 'Starting setup' : 'Sending your selection to the local helper');
    let submitted = false;
    try {
      const form = new FormData();
      if (!install) {
        form.set('options', JSON.stringify(options));
        for (const [name, blob] of Object.entries(files)) form.set(name, blob, name);
      }
      await call(id, (install ? 'install' : 'run') + query, signal, install ? undefined : form);
      submitted = true;
      for (;;) {
        const s = await status(id, signal, job);
        signal.throwIfAborted();
        if (s.error) throw Error(s.error);
        if (s.done) {
          connect({ ready: s.ready });
          if (install) {
            if (!s.ready) throw Error('Setup did not finish. Check space on this computer and try again.');
            break;
          }
          const count = s.count ?? 1;
          const errors: string[] = [];
          setSaving(true);
          for (let index = 1; index <= count; index++) {
            report(count > 1 ? 'Saving clip ' + index + ' of ' + count : 'Saving the result');
            const response = await call(id, 'result' + query + '&index=' + index, signal);
            const blob = await response.blob();
            signal.throwIfAborted();
            if (!blob.size || !/^(audio|video)\//.test(blob.type))
              throw Error('The helper returned an unreadable file. Check the source media and try again.');
            const ext = blob.type.startsWith('audio/') ? '.wav' : '.mp4';
            const file = new File([blob], id + (count > 1 ? '-' + index : '') + ext, { type: blob.type });
            show(prev => [...prev, {file}]);
            try {
              const creationId = await onResult(file);
              if (creationId) show(prev => prev.map(item => item.file === file ? {file, creationId} : item));
            }
            catch { errors.push(file.name); }
            signal.throwIfAborted();
          }
          if (errors.length) fail('Could not save ' + errors.join(', ') + '. Download a copy before leaving.');
          break;
        }
        report(s.stage || (install ? 'Setting up on this computer' : 'Processing your selection'));
        await new Promise(resolve => setTimeout(resolve, 900));
        signal.throwIfAborted();
      }
    } catch (e) {
      if (active.current !== control) return;
      if (submitted && !signal.aborted) cancel();
      fail(signal.aborted ? 'Stopped. Check any paid requests before repeating them.' : (e as Error).message);
    } finally {
      signal.removeEventListener('abort', cancel);
      if (active.current === control) {
        active.current = null;
        report('');
        setSaving(false);
        onBusy?.(false);
      }
    }
  }
  const blocked = !connected || connected.error || connected.job;
  return <section className="module-run stack" aria-label={title}>
    <strong>{title}</strong>
    <small className="dim">{requirements}</small>
    {stage ? <div className="row wrap">
      <span role="status">{stage}</span>
      {!saving && <Button onClick={() => active.current?.abort()}>Cancel</Button>}
    </div> : blocked ? <>
      {!error && <span role="status">{connected?.job ? 'This tool is busy. Check again when the current job finishes.' : 'Checking setup…'}</span>}
      {(error || connected?.job) && (local()
        ? <Button onClick={() => retry(n => n + 1)}>Check again</Button>
        : <a href={helper() + '/' + location.hash} rel="noreferrer">Open local studio</a>)}
      {error && <details><summary>Advanced</summary>Start the local copy with <code>npm start</code> in the browser studio folder.</details>}
    </> : connected.ready
      ? <Button tone="lime" disabled={disabled} onClick={() => void start(false)}>{label || 'Create'}</Button>
      : <Button tone="lime" disabled={setupDisabled} onClick={() => void start(true)}>Install on this computer</Button>}
    {error && <p role="alert">{error}</p>}
    {results.map(item => <Output key={item.file.name} {...item}/>)}
  </section>;
}
