import { QuickSetup } from '../../kit/quick-setup.tsx';
import { inspectComputer, inspectWorkflow, LOCAL_MODELS, providerById } from '@openhiggsfield/providers';
import { sources } from '@openhiggsfield/studio-core';
import { Button, LinkButton, Segments } from '@openhiggsfield/ui';
import { ArrowUpRight, Cpu, ExternalLink, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLive } from '../../kit/live.ts';
import { modelRoute } from '../../kit/model-route.ts';
import { NotebookCard, SourceCard } from '../../kit/source-dialog.tsx';
import { contextOf } from '../../kit/studio.ts';
import { ProviderUsage } from './provider-usage.tsx';
import './gpu.css';

const modes = [['comfyui', 'ComfyUI'], ['device', 'Local runner'], ['colab', 'Google Colab']] as const;
type Mode = typeof modes[number][0];
const gib = (n?: number) => n === undefined ? 'Unknown' : (n / 2 ** 30).toFixed(1) + ' GiB';

function Hardware() {
  const [attempt, refresh] = useState(0);
  const [error, fail] = useState('');
  const [devices, set] = useState<Awaited<ReturnType<typeof inspectComputer>>>();
  useEffect(() => {
    const request = new AbortController();
    fail(''); set(undefined);
    void inspectComputer({ ...contextOf('comfyui'), signal: request.signal })
      .then(list => { if (!request.signal.aborted) set(list); })
      .catch(e => { if (!request.signal.aborted) fail(e.message); });
    return () => request.abort();
  }, [attempt]);
  return <div className="panel stack" aria-live="polite">
    <div className="row between"><h3>My devices</h3><Button size="small" onClick={() => refresh(attempt + 1)}><RefreshCw size={14}/> Refresh devices</Button></div>
    {error ? <p role="alert">{error}</p> : !devices ? <p>Reading ComfyUI…</p> : devices.length === 0 ? <p>No devices reported.</p> : devices.map(({ name, total, free }, i) =>
      <div key={i} className="stack"><strong>{name}</strong><span className="dim">{gib(free)} free of {gib(total)} device memory</span>
        {total !== undefined && total > 0 && free !== undefined && <meter aria-label="Memory in use" max={total} value={Math.max(0, total - free)}/>}
      </div>)}
  </div>;
}

function Workflow({ connected }: { connected: boolean }) {
  const [model, choose] = useState(LOCAL_MODELS[0]!);
  const [attempt, refresh] = useState(0);
  const [error, fail] = useState('');
  const [report, set] = useState<Awaited<ReturnType<typeof inspectWorkflow>>>();
  const [checking, check] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fail(''); set(undefined);
    void inspectWorkflow(model, connected && checking ? { ...contextOf('comfyui'), signal: request.signal } : undefined)
      .then(result => { if (!request.signal.aborted) set(result); })
      .catch(e => { if (!request.signal.aborted) fail(e.message); });
    return () => request.abort();
  }, [model, connected, checking, attempt]);
  return <section className="section">
    <div className="section-head"><div><h2>Explore local workflows</h2><p>Check the nodes and model files for a default run. No job, upload or download starts here.</p></div></div>
    <div className="gpu-layout">
      <div className="gpu-list">{LOCAL_MODELS.map(item =>
        <button type="button" key={item.id} aria-pressed={model === item} onClick={() => { choose(item); check(false); }}>
          {item.name}<span>{item.output}</span>
        </button>)}</div>
      <div className="panel stack gpu-report">
        <h3>{model.name}</h3><p className="dim">{model.about}</p>
        <div className="row wrap">
          {connected && <Button size="small" disabled={!report && !error} onClick={() => { check(true); refresh(attempt + 1); }}>Check installation</Button>}
          <LinkButton size="small" tone="lime" href={modelRoute(model)}>Open {model.id === 'lip-sync' ? 'Lip sync' : model.id.startsWith('upscale') ? 'Upscale' : model.output === 'image' ? 'Image' : 'Video'} <ArrowUpRight size={14}/></LinkButton>
        </div>
        {!connected && <p className="small dim">Connect ComfyUI above to check installed files.</p>}
        <div aria-live="polite" className="stack">
          {error ? <p role="alert">{error}</p> : !report ? <p>Checking…</p> : <>
            <strong>{report.nodes} node types · {report.files.length} model files</strong>
            {checking && connected && <p className="small dim">{report.unknown.length ? 'Could not verify nodes — ' + report.unknown.join(', ') : 'All node types found.'} Other input combinations can require additional files.</p>}
            {report.files.map(({ name, status, source }) =>
              <div className="gpu-file" key={name}>
                <div><code>{name}</code>{source && <small>models/{source.folder} · {source.gb} GB · <a target="_blank" rel="noreferrer" href={source.page}>{source.license} <ExternalLink size={11}/></a></small>}</div>
                {connected && checking && <span data-status={status}>{status === 'unknown' ? 'Unverified' : status === 'installed' ? 'Installed' : 'Missing'}</span>}
              </div>)}
          </>}
        </div>
      </div>
    </div>
  </section>;
}

function AdvancedGPU() {
  const comfy = useLive(sources).comfyui;
  const [mode, set] = useState<Mode>('comfyui');
  return <div>
    <section className="section" id="gpu-setup">
      <div className="section-head"><h2>My computers & GPUs</h2><LinkButton href="#/mcp">Connect MCP</LinkButton></div>
      <Segments value={mode} onChange={set} options={modes} label="Compute source"/>
      <div className="gpu-setup">
        {mode === 'colab' ? <NotebookCard/> : <SourceCard key={mode} provider={providerById(mode)!} start={mode === 'comfyui'}/>}
        {mode === 'comfyui' && comfy?.on ? <Hardware key={comfy.url}/> : <div className="gpu-note">
          <Cpu size={24}/><h3>{mode === 'comfyui' ? 'Already running ComfyUI?' : mode === 'device' ? 'Check hardware before installing' : 'Work in a separate notebook'}</h3>
          <p>{mode === 'comfyui' ? 'Connect to inspect device memory, then check the model files for each workflow below.' : mode === 'device' ? 'The paired runner checks your hardware and free space. Review the model licence before downloading.' : 'Review GPU availability and pricing in Colab. Bring your downloaded file back into Library.'}</p>
        </div>}
      </div>
    </section>
    <Workflow key={comfy?.on ? comfy.url : 'offline'} connected={Boolean(comfy?.on)}/>
  </div>;
}

export default function GPU() {
  return <div className="page gpu-page"><QuickSetup><AdvancedGPU /></QuickSetup><ProviderUsage/></div>;
}
