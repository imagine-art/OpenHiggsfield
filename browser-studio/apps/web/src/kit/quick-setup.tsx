import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Cloud, Download, Laptop, KeyRound } from 'lucide-react';
import { browserSpeech, inspectDevice, installModel, isTurbo, isWan, pixelArt, preferredImage, startDesktop, wan, type Device } from '@openhiggsfield/providers';
import { Button, Spinner } from '@openhiggsfield/ui';
import { launcher } from './launcher.ts';
import { modelRoute } from './model-route.ts';
import { NotebookCard } from './notebook-card.tsx';
import { applyDeviceStatus, connect, mediaProvider, type SetupKind } from './studio.ts';
import { ApiSetup, TextSetup } from './api-setup.tsx';
import { GpuCommand } from './gpu-command.tsx';
import { bestMatch, discover, goals, names, runner, type Goal, type Inventory, type Match } from './setup-models.ts';
import { SetupDiagnostics } from './setup-diagnostics.tsx';
import './quick-setup.css';

const release = 'https://github.com/imagine-art/OpenHiggsfield/releases/latest';
const browserTools = [
  ['Remove a background', 'Cut out the main subject on this device', '#/apps/image-background-remover', 'product-shot'],
  ['Edit a photo', 'Brush, remove or adjust a region', '#/image-editing', 'relight'],
  ['Edit a video', 'Cut, brighten and change perspective', '#/editing-room?tool=moments', 'video-restyle'],
  ['Make an animatic', 'Turn a story and your audio into video', '#/storyboard-generator?mode=animatic', 'storyboard-sheet'],
  ['Design motion', 'Animate titles, logos and charts', '#/motion-design', 'ember-tide']
] as const;
type Page = 'api' | 'text' | 'start' | 'goal' | 'best' | 'choose' | 'browser' | 'cloud' | 'provider';

function ProviderSetup({close}:{close?:()=>void}) {
  const [status,set] = useState<Device>();
  const [busy,wait] = useState(!!launcher);
  const [retry,refresh] = useState(0);
  const [failed,warn] = useState(false);
  useEffect(()=>{
    if (!launcher) return;
    const stop = new AbortController();
    wait(true);warn(false);set(undefined);
    void inspectDevice(launcher.token,launcher.origin,AbortSignal.any([stop.signal,AbortSignal.timeout(8000)]))
      .then(s=>{if(!stop.signal.aborted)set(s);})
      .catch(()=>{if(!stop.signal.aborted)warn(true);})
      .finally(()=>{if(!stop.signal.aborted)wait(false);});
    return ()=>stop.abort();
  },[retry]);
  const selected = preferredImage(status);
  return <section className="starter-result">
    <Cloud/>
    {busy ? <div className="row"><Spinner/>Checking this launcher…</div> :
      selected && status && launcher ? <>
        <h2>{selected.name}</h2>
        <p>Selected in your private launcher. Send a text prompt for one image. {selected.maker} may charge your account. You’ll review each prompt before it is sent.</p>
        <Button tone="lime" onClick={()=>{
          if (!launcher) return;
          applyDeviceStatus(launcher.token,status,launcher.origin);
          close?.();window.location.hash=modelRoute(selected);
        }}>Open Image with {selected.maker} <ArrowRight size={15}/></Button>
        <small className="dim">To switch providers, close the launcher and reopen Start with provider.</small>
      </> : <>
        <h2>Start with provider</h2>
        <p>Make a picture through fal, Replicate or ImagineArt. Each service may charge you. Check your plan before sending a prompt.</p>
        <ol className="starter-provider">
          <li>On your computer, unzip the desktop launcher and open <strong>Start with provider</strong> in the folder.</li>
          <li>Use the arrow keys to choose a service and press Enter. Paste your key into the private launcher prompt. It lasts until you close that window.</li>
          <li>In the new studio tab, open <strong>Use API → Private launcher</strong> and select Open Image.</li>
        </ol>
        <a className="btn btn-lime" href={release} target="_blank" rel="noreferrer"><Download size={15}/>Get the launcher</a>
      </>}
    {failed && <p role="alert">The launcher did not answer. Open Start with provider again.</p>}
    {launcher && !busy && <Button size="small" tone="plain" onClick={()=>refresh(retry+1)}>Check again</Button>}
  </section>;
}

function LocalLauncher({ desktop, busy, start, video }: { video: boolean; desktop?: Device['desktop']; busy: boolean; start: () => void }) {
  if (launcher) {
    if (desktop === 'opening') return <div className="row"><Spinner />Opening ComfyUI Desktop. We’ll check again automatically.</div>;
    if (desktop === 'start') return <>
      <p>ComfyUI Desktop runs models in a separate app on this computer.</p>
      <Button tone="lime" busy={busy} onClick={start}>Start ComfyUI Desktop</Button>
    </>;
    if (desktop === 'restart') return <p>Close the studio launcher and open Start OpenHiggsfield again to find your installation.</p>;
    if (desktop === 'manual') return <p>Open ComfyUI separately on this computer, then check again.</p>;
    return <GpuCommand video={video} />;
  }
  if (/Android|iPhone|iPad/i.test(navigator.userAgent)) return <p>For local generation, open the desktop launcher on your computer. On this device, choose a browser tool or use the cloud.</p>;
  return <GpuCommand video={video} />;
}

function LocalSetup({ goal, close, onUse }: { onUse?: (id: string) => boolean; goal?: Goal; close?: () => void }) {
  const [found, set] = useState<Inventory>();
  const [attempt, refresh] = useState(0);
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    let mounted = true;
    const deadline = Date.now() + 90_000;
    let timer: ReturnType<typeof setTimeout>;
    const request = new AbortController();
    set(undefined);
    warn('');
    const poll = async () => {
      try {
        const result = await discover(goal, AbortSignal.any([request.signal, AbortSignal.timeout(8000)]));
        if (!mounted) return;
        const desktop = launcher && result.status?.desktop;
        if (!result.engine && (desktop === 'opening' || (opening && (desktop === 'start' || !desktop)))) {
          if (Date.now() >= deadline) {
            set(undefined);
            warn('ComfyUI is taking longer than expected. Finish setup in its window, then check again.');
            return;
          }
          if (result.status) set({ ...result, status:{ ...result.status, desktop:'opening' } });
          timer = setTimeout(poll, 2000);
          return;
        }
        set(result);
        if (result.status?.installing) timer = setTimeout(poll, 1500);
      } catch { if (mounted) warn('The check took too long. Make sure the desktop app is running and try again.'); }
    };
    void poll();
    return () => { mounted = false; clearTimeout(timer); request.abort(); };
  }, [goal, attempt, opening]);
  async function start() {
    if (!launcher || found?.status?.desktop !== 'start' || found.engine || busy) return;
    wait(true);
    warn('');
    try {
      await startDesktop(launcher.token, launcher.origin, AbortSignal.timeout(12000));
      setOpening(true);
      refresh(n => n + 1);
    } catch { warn('Could not open ComfyUI Desktop. Start it separately and check again.'); }
    finally { wait(false); }
  }
  const selected = found && bestMatch(found.options);
  const status = found?.status;
  const imageGoal = !goal || goal.id === 'z-image' || goal.id === 'edit';
  const recommendation = imageGoal && isTurbo(status?.recommendation) ? status?.recommendation : undefined;
  const film = (!goal || goal.id === 'video') && isWan(status?.video) ? status.video : undefined;
  const canFilm = film?.canInstall && !film.installed && !status?.installing;
  const canInstall = recommendation && !recommendation.installed && status?.comfy &&
    status.diskGB !== null && status.diskGB >= 14 && !status.installing && (status.progress !== 100 || status.error);
  async function open(option: Match) {
    wait(true);
    warn('');
    try {
      if (option.device) {
        const pair = runner();
        if (!pair) throw Error();
        applyDeviceStatus(pair.token, option.device, pair.origin);
      } else if (option.url) {
        await connect('comfyui', { key: '', url: option.url, remember: false });
      }
      if (onUse && !onUse(option.model.provider)) {
        warn('This model cannot use the current inputs. Choose another model or adjust your draft.');
        return;
      }
      mediaProvider.set(option.model.provider);
      close?.();
      if (onUse) return;
      if (goal?.id === 'edit') {
        if (!/^#\/(?:image-editing|ai\/image\/edit)(?:\?|$)/.test(window.location.hash)) window.location.hash = '#/image-editing';
      } else window.location.hash = modelRoute(option.model);
    } catch { warn('The connection was lost. Check this computer again.'); }
    finally { wait(false); }
  }
  async function install(video = false) {
    const pair = runner();
    if (!pair || !(video ? canFilm : canInstall)) return;
    wait(true);
    warn('');
    try {
      await installModel(pair.token, video ? wan.id : recommendation!.id, pair.origin);
      refresh(n => n + 1);
    } catch { warn('Could not start this download. Check free space and try again.'); }
    finally { wait(false); }
  }
  const noMatch = goal ? !selected : !found?.options.some(m => m.available && !m.memoryWarning);
  return <section className="starter-result" aria-live="polite">
    {goal && <span className="starter-task">{goal.title}</span>}
    {!found && !error && <div className="row"><Spinner />Checking this computer for installed models…</div>}
    {found?.issues?.map(issue => <p key={issue}>{issue}</p>)}
    {found && goal && selected && <div className="starter-ready">
      <CheckCircle2 size={24} /><h2>{names(selected)}</h2>
      <p>{selected.device ? 'This model is installed and fits the memory reported by your computer.' : 'We found the required tools and files on this computer. No model download is needed.'}</p>
      {selected.device && selected.model.output === 'video' && <p>{selected.model.about}</p>}
      <Button tone="lime" busy={busy} onClick={() => void open(selected)}>{onUse ? 'Use model' : 'Open ' + (goal.id === 'edit' ? 'Image editor' : goal.tool)} <ArrowRight size={15} /></Button>
    </div>}
    {found && (noMatch || (!goal && (canInstall || status?.installing))) && <div className="starter-help">
      {status?.installing ? <>
        <p>Downloading and checking the model · {status.progress}%</p>
        <progress aria-label="Model download" max={100} value={status.progress} />
      </> : canInstall && recommendation ? <>
        <h2>{recommendation.name}</h2>
        <p>This model fits your computer. The {recommendation.gb} GB download stays on this device. <a href={recommendation.url} target="_blank" rel="noreferrer"><u>{recommendation.license} license</u></a></p>
        <Button tone="lime" busy={busy} onClick={() => void install()}><Download size={16} />{status?.error ? 'Retry download' : 'Download model'}</Button>
      </> : noMatch && !canFilm && <>
        <h2>{found.engine ? 'No verified match yet' : 'No local model found'}</h2>
        {!found.engine ? <LocalLauncher video={goal?.id === 'video'} desktop={status?.desktop} busy={busy} start={() => void start()} /> :
          !status && (imageGoal || goal?.id === 'video') ? <GpuCommand video={goal?.id === 'video'} /> :
          goal?.id === 'video' && film?.reason ? <p>{film.reason}</p> :
          status?.progress === 100 && recommendation && !recommendation.installed && !status.error ? <p>Refresh the model list in ComfyUI Desktop, then check again.</p> :
          imageGoal && !recommendation?.installed && status?.diskGB != null && status.diskGB < 14 ? <p>Free up space so at least 14 GB is available, then check again.</p> :
          imageGoal && status?.manualOptions && !status.recommendation ? <p>This computer may need more memory. Try a browser tool or choose a model manually.</p> :
          found.options.some(m => m.memoryWarning) ? <p>This model needs more memory. Try a browser tool or use the cloud.</p> :
          found.options.some(m => m.available && m.manual) ? <p>The installed models have use restrictions. Review them under Choose a model or Advanced.</p> :
          <p>Start ComfyUI Desktop, restart the launcher and check again. You can also use browser tools.</p>}
      </>}
      {status?.error && <p role="alert">{status.error || 'The download did not finish. Check your connection and free space, then retry.'}</p>}
    </div>}
    {(status?.error || error || (found && noMatch && !canInstall && !canFilm && !status?.installing)) &&
      <SetupDiagnostics
        status={status}
        error={error}
        model={goal?.id === 'video' ? wan.id : (status?.failure?.model ?? recommendation?.id)}
        variant={goal?.id === 'video' ? film?.variant : status?.failure?.variant}
        missingNodes={film?.missingNodes}
        issues={found?.issues}
      />}
    {canFilm && film && <div className="starter-help">
      <h2>{film.name}</h2>
      <p>Make a silent clip of 3 to 5 seconds. The {film.gb} GB download stays on this computer. <a href={film.variant === 'compact' ? 'https://huggingface.co/samuelchristlie/Wan2.1-VACE-1.3B-GGUF' : 'https://huggingface.co/Comfy-Org/Wan-2.1'} target="_blank" rel="noreferrer"><u>Apache-2.0 license</u></a></p>
      {film.variant === 'compact' && <p>{film.supportsReference === true && film.referenceMode === 'first-frame'
        ? 'You can also add a picture as the first frame.'
        : 'Text only with this setup. To start from a picture, update ComfyUI and check again.'}</p>}
      <Button tone="lime" busy={busy} onClick={() => void install(true)}><Download size={16} />{status?.error ? 'Retry video download' : 'Download video model'}</Button>
    </div>}
    {goal?.id === 'z-image' && (error || (found && noMatch && !status?.installing)) &&
      <a className="btn btn-soft" href={modelRoute(pixelArt)} onClick={close}>Try 16 × 16 pixel art in this browser</a>}
    {goal?.id === 'edit' && (error || (found && noMatch && !status?.installing)) &&
      <a className="btn btn-soft" href={/^#\/(?:image-editing|ai\/image\/edit)(?:\?|$)/.test(location.hash) ? location.hash : '#/image-editing'} onClick={close}>Adjust or remove in this browser</a>}
    {found && !goal && <div className="starter-models">
      {found.options.toSorted((a,b) => Number(b.available) - Number(a.available)).map(option => {
        const label = option.device ? (option.model.output === 'video' ? 'Make a video' : 'Make an image') : goals.find(g => g.id === option.model.id)?.title;
        const ready = option.available && !option.memoryWarning;
        return <button key={option.model.provider + option.model.id} type="button" disabled={busy || !ready} onClick={() => void open(option)}>
          <span><strong>{names(option)}</strong><small>{label}{option.manual && option.available ? ' · Manual only · Check use restrictions' : ''}</small></span>
          <span>{option.memoryWarning ? 'Needs more memory' : ready ? 'Open' : 'Unavailable'}</span>
        </button>;
      })}
    </div>}
    {error && <p role="alert">{error}</p>}
    {(found || error) && !found?.status?.installing && (error || status?.desktop !== 'opening') &&
      <Button size="small" tone="plain" disabled={busy} onClick={() => { setOpening(false); refresh(n => n + 1); }}>Check again</Button>}
  </section>;
}

export function QuickSetup({ children, close, kind, onUse }: {
  children: ReactNode; close?: () => void; kind?: SetupKind; onUse?: (id: string) => boolean;
}) {
  const [page, choose] = useState<Page>(kind === 'text' ? 'text' : kind === 'edit' ? 'best' : 'start');
  const [goal, select] = useState<Goal>(goals[kind === 'video' ? 1 : kind === 'edit' ? 2 : 0]);
  const [advanced, toggle] = useState(false);
  function enter(next: Page) { choose(next); toggle(false); }
  const titles: Record<Page, string> = {
    start: 'How do you want to run it?', api: 'Use API', best: 'Run on your own GPU',
    text: 'Language model', choose: 'Choose a model', goal: 'What do you want to make?',
    provider: 'Private launcher', browser: 'Browser tools', cloud: 'Google Colab'
  };
  return <div className="starter">
    <div className="starter-body">
      {page !== 'start' && !(kind === 'edit' && page === 'best') && <Button tone="plain" size="small" onClick={() => enter(
        kind === 'edit' ? 'best' : page === 'provider' || (page === 'text' && kind !== 'text') ? 'api' : 'start'
      )}><ArrowLeft size={14} />Back</Button>}
      <h1>{titles[page]}</h1>
      {page === 'start' && <div className="starter-decision">
        <button type="button" aria-label="Use API" onClick={() => enter(kind === 'text' ? 'text' : 'api')}>
          <KeyRound /><strong>Use API</strong><span>Compare prices and add your key once.</span><ArrowRight />
        </button>
        <button type="button" aria-label="Run on your own GPU" onClick={() => enter('best')}>
          <Laptop /><strong>Run on your own GPU</strong><span>Set up a model on your computer.</span><ArrowRight />
        </button>
      </div>}
      {page === 'api' && <ApiSetup kind={kind} close={close} onUse={onUse} text={() => enter('text')} privateSetup={() => enter('provider')} />}
      {page === 'text' && <TextSetup close={close} />}
      {page === 'provider' && <ProviderSetup close={close} />}
      {page === 'best' && (kind === 'text' ? <TextSetup close={close} local /> :
        kind === 'audio' ? <a className="btn btn-lime" href={modelRoute(browserSpeech)} onClick={close}>Use Kokoro on this device · 124 MB</a> :
        <>
          {!kind && <div className="row">
            {goals.slice(0,2).map(item => <Button key={item.id} tone={goal === item ? 'lime' : 'soft'} onClick={() => select(item)}>{item.title}</Button>)}
          </div>}
          <LocalSetup key={goal.id} goal={goal} close={close} onUse={onUse} />
        </>)}
      {page === 'goal' && <div className="starter-goals">{goals.map(item => <button type="button" key={item.id} onClick={() => { select(item); enter('best'); }}>
        {item.title}<ArrowRight size={14} /></button>)}</div>}
      {page === 'choose' && <>
        <a href={modelRoute(pixelArt)} onClick={close} className="btn btn-soft">Mini Pixel Art · 16 × 16 · 50 MB</a>
        <a href={modelRoute(browserSpeech)} onClick={close} className="btn btn-soft">Kokoro · English speech · 124 MB</a>
        <LocalSetup close={close} />
      </>}
      {page === 'browser' && <div className="starter-browser">{browserTools.map(([name, about, href, cover]) =>
        <a key={href} href={href} onClick={close}><img src={'./reel/' + cover + '.avif'} alt="" /><span><strong>{name}</strong><small>{about}</small></span></a>)}</div>}
      {page === 'cloud' && <NotebookCard close={close} />}
      <button type="button" className="starter-advanced" aria-expanded={advanced} onClick={() => toggle(!advanced)}>Advanced <ChevronDown size={14} /></button>
    </div>
    {advanced && <div className="starter-manual">
      <div className="starter-alternatives">
        <a className="btn btn-soft" href="#/home?start=film" onClick={close}>Try your first film</a>
        <Button onClick={() => enter('choose')}>Choose a model</Button>
        <Button onClick={() => enter('goal')}>Other GPU tasks</Button>
        <Button onClick={() => enter('browser')}>Use browser tools</Button>
        <Button onClick={() => enter('cloud')}>Google Colab</Button>
      </div>
      {children}
    </div>}
  </div>;
}
