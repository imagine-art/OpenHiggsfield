/** What pages use to make things. Pages never talk to a service directly. */
import { PlainError, type ChatMessage, type ChatTool, type Creation, type GenerateRequest, type MediaKind, type ModelSpec, type Provider, type ProviderContext } from '@openhiggsfield/contracts';
import { browserSpeech, pixelArt, launcherImage, preferredImage, inspectDevice, deviceModels, editSelection, turbo, type Device, LOCAL_MODELS, missing, providerById, PROVIDERS, connectImagine } from '@openhiggsfield/providers';
import { creations, trash, elements, flows, boards, edits, generate, isRunning, live, projects, projectTrash, resume, saveSource, sources, trouble, type Source } from '@openhiggsfield/studio-core';
import { toast } from '@openhiggsfield/ui';
import { launcher, localContext } from './launcher.ts';
import { imagineQuote } from './imagine-quote.ts';
import { approve, approveMedia, modelKey } from './usage.ts';
import snapshot from '../data/models.json';

export interface ModelList { models: ModelSpec[]; text?: string[]; state: 'listed' | 'loading' | 'ready' | 'failed'; error?: string }
const listed = [browserSpeech, pixelArt, ...LOCAL_MODELS, ...(snapshot.models as unknown as ModelSpec[])];
export const LISTED_ON = snapshot.taken;
export const modelLists = live<Record<string, ModelList>>(Object.fromEntries(PROVIDERS.map((p) => [p.id, { models: listed.filter((m) => m.provider === p.id), state: p.needs === 'none' ? 'ready' : 'listed' }])));
const setList = (id: string, list: ModelList) => modelLists.set((now) => ({ ...now, [id]: list }));
export const contextOf = (id: string, candidate?: Omit<Source, 'on'>): ProviderContext => {
  if (id === 'imagineart') return { key: '', url: '', connected: () => isOn(id) };
  if (id === launcherImage.id) return {
    key: launcher?.token ?? '',url:launcher?.origin ?? '',
    approveImage:(service,model,prompt)=>approve(service,model,1,prompt,modelKey('launcher-image',service.toLowerCase())),
  };
  if (id === pixelArt.provider) return { key: '', url: '', makeSprite: async options => {
    const kit = await import('@openhiggsfield/on-device').catch(() => { throw new PlainError('Reload this page to make a sprite.'); });
    return kit.makeSprite(options);
  } };
  if (id === browserSpeech.provider) return { key: '', url: '', speak: async (options) => {
    const kit = await import('@openhiggsfield/on-device').catch(() => { throw new PlainError('Could not load browser speech. Reload the page and try again.'); });
    return kit.speak({ ...options, localFiles: Boolean(launcher) });
  } };
  const s = candidate ?? sources.get()[id];
  if (id === 'comfyui') return localContext(s?.url || launcher?.comfy || providerById(id)!.defaultUrl!);
  return { key: s?.key ?? '', url: s?.url || (providerById(id)?.defaultUrl ?? ''),
    connected: () => isOn(id) && sources.get()[id]?.key === s?.key,
    approveTransfer: (model, summary) => {
      const provider = providerById(id);
      return !!provider && isOn(id) && sources.get()[id] === s && approve(provider.name, model, 1, summary, modelKey(id,model)) && sources.get()[id] === s;
    },
  };
};
export const isOn = (id: string) => id===launcherImage.id ? !!launcher && modelLists.get()[id]?.state==='ready' : providerById(id)?.needs === 'none' || Boolean(sources.get()[id]?.on);
export const anySource = (all: Record<string, Source> = sources.get()) => Object.values(all).some((s) => s.on);

/** Opened when something needs a source, with the reason as its first line. */
export type SetupKind = MediaKind | 'text' | 'edit';
export const sourceDialog = live<{ open: boolean; reason: string; provider?: string; kind?: SetupKind; use?: (id: string) => boolean }>({ open: false, reason: '' });
export const askForSource = (reason = '', provider?: string) => sourceDialog.set({ open: true, reason, provider });

export const askForSetup = (kind: SetupKind, use?: (id: string) => boolean, reason = '') =>
  sourceDialog.set({ open: true, reason, kind, use });

function preference(key: string) {
  const name = 'openhiggsfield.preferred.' + key;
  let saved = '';
  try { saved = localStorage.getItem(name) || ''; } catch { /* In-memory only. */ }
  const value = live(saved);
  value.subscribe(() => {
    try { localStorage.setItem(name, value.get()); } catch { /* In-memory only. */ }
  });
  return value;
}
export const mediaProvider = preference('media');
export const textProvider = preference('text');

async function refresh(id: string, candidate?: Omit<Source, 'on'>): Promise<void> {
  const provider = providerById(id); if (!provider) throw new PlainError('Unknown provider.'); const before = modelLists.get()[id]; setList(id, { models: before?.models ?? [], state: 'loading' });
  try {
    let text: string[] | undefined;
    const context = contextOf(id, candidate);
    if (id === 'imagineart') {
      // The public catalogue alone cannot verify the local runner's key.
      context.signal = AbortSignal.timeout(30_000);
      await connectImagine(context);
    }
    const models = await provider.models(context, (ids) => { text = ids; });
    if (id === 'imagineart' && !models.length) throw new PlainError('ImagineArt returned no image or video models. Try connecting again.');
    setList(id, { models, text, state: 'ready' });
  } catch (error) { setList(id, { models: before?.models ?? [], state: 'failed', error: error instanceof Error ? error.message : 'It did not answer.' }); throw error; }
}
/** Tries a source and keeps it only when it answers. */
export async function connect(id: string, source: Omit<Source, 'on'>): Promise<void> {
  const candidate = id === 'imagineart' ? { key: '', url: '', remember: false } : source;
  await refresh(id, candidate);
  saveSource(id, { ...candidate, on: true });
}
export function disconnect(id: string) { saveSource(id, undefined); setList(id, { models: listed.filter((m) => m.provider === id), state: 'listed' }); }

/** Publish exactly the checkpoint list that was verified with this pairing token. */
export function applyDeviceStatus(key: string, status: Device, url = launcher?.origin ?? '') {
  if (launcher && launcher.origin===url && launcher.token===key) {
    const model = preferredImage(status);
    setList(launcherImage.id,model ? {models:[model],state:'ready'} : {models:[],state:'listed'});
  }
  const models = deviceModels(status);
  if (!status.comfy || status.installing || !models.length) {
    if (sources.get().device) disconnect('device');
    return;
  }
  setList('device', { models, state: 'ready' });
  saveSource('device', { key, url, remember: false, on: true });
}

const order = (m: ModelSpec) => {
  if (!isOn(m.provider)) return 3;
  if (m.provider !== mediaProvider.get()) return 2;
  // Start with a prompt-only model when possible. Editors still apply their own filters.
  return Object.values(m.slots).some(slot => slot?.required) ? 1 : 0;
};
/** Every known model of one kind, the ones that can run now first. */
export const modelsOf = (kind: MediaKind, lists = modelLists.get()) => Object.values(lists).flatMap((l) => l.models).filter((m) => m.output === kind).sort((a, b) => order(a) - order(b));
/** Respect a connected source first, then offer the local workflow before a cloud signup. */
export function suggestedModel(models: ModelSpec[]) {
  return models.find((m) => isOn(m.provider)) ?? models.find((m) => providerById(m.provider)?.local) ?? models[0];
}
export async function describe(model: ModelSpec): Promise<ModelSpec> { const p = providerById(model.provider); if (!model.partial || !p?.describe || !isOn(model.provider)) return model; const full = await p.describe(model, contextOf(model.provider)); const { partial: _partial, ...rest } = full; setList(model.provider, { ...modelLists.get()[model.provider]!, models: modelLists.get()[model.provider]!.models.map((m) => (m.id === model.id ? rest : m)) }); return rest; }

/** Puts pictures where this model takes them: some have a start frame, others only references. */
export function fit(r: GenerateRequest): GenerateRequest {
  const { start, references } = r.model.slots; const { start: first, references: many, ...rest } = r;
  if (first && !start && references) return { ...rest, references: [first, ...(many ?? [])] };
  if (many?.length === 1 && !references && start && !first) return { ...rest, start: many[0]! };
  return r;
}
/** Starts a generation. Returns undefined when something is missing, after telling the user what. */
interface RunOptions { useSource?: (id: string) => boolean; id?: string; signal?: AbortSignal; onStatus?: (note: string) => void; canStart?: () => boolean }
export function run(request: GenerateRequest, from: string, options?: RunOptions): Promise<Creation> | undefined {
  return submit(request,from,1,options)[0];
}

export function runBatch(request: GenerateRequest, from: string, count:number, useSource?: (id: string) => boolean): Promise<Creation>[] {
  return submit(request,from,count,{useSource});
}

// The paired runner accepts one job at a time. Record every job immediately
// so a pending seed is visible and can be stopped before its turn.
let pairedReady = Promise.resolve();
function pairedJob(request: GenerateRequest, provider: Provider, context: ProviderContext, from: string, id?: string) {
  const previous = pairedReady;
  const job = generate(request, { ...provider, async generate(input, current) {
    const { signal } = current;
    signal?.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const stop = () => reject(signal?.reason);
      signal?.addEventListener('abort', stop, { once:true });
      void previous.then(() => {
        signal?.removeEventListener('abort', stop);
        resolve();
      });
    });
    signal?.throwIfAborted();
    const paired = sources.get().device;
    if (!paired?.on || paired.url !== context.url || paired.key !== context.key)
      throw new PlainError('The local connection changed. Check the model and try again.');
    return provider.generate(input, current);
  } }, context, from, id);
  // A stopped middle job must never let its successor overtake a running job.
  pairedReady = Promise.allSettled([previous, job]).then(() => undefined);
  return job;
}

function submit(request: GenerateRequest, from: string, count:number, options?: RunOptions): Promise<Creation>[] {
  const provider = providerById(request.model.provider);
  const expired = () => options?.signal?.aborted || options?.canStart?.() === false;
  if (!provider || !Number.isSafeInteger(count) || count < 1 || count > 64 || expired()) return [];
  request = fit(request);
  if (!isOn(provider.id)) {
    askForSetup(request.model.output, options?.useSource);
    return [];
  }
  const lack = missing(request);
  if (lack) { toast(lack, { bad: true }); return []; }
  const source = sources.get()[provider.id];
  if (provider.id === launcherImage.id) {
    // The launcher verifies its active service immediately before one mandatory approval.
    if (count !== 1) return [];
  } else if (!provider.local) {
    // The duration cache for per-second prices uses the original media blobs.
    const quote = imagineQuote(request, count);
    request=structuredClone(request);
    if (!approveMedia(provider.name,request,count,quote) || source !== sources.get()[provider.id] || !isOn(provider.id) || expired()) {
      toast('Cancelled. Nothing sent.');
      return [];
    }
  }
  const context = {...contextOf(provider.id), signal:options?.signal, onStatus:options?.onStatus};
  // The launcher asks after checking its provider. A blocking dialog can outlast an MCP request.
  const approveImage = context.approveImage;
  if (approveImage && options?.canStart) context.approveImage = (...args) => !expired() && approveImage(...args) && !expired();
  const start = provider.id === 'device' ? pairedJob : generate;
  return Array.from({length:count},(_,i)=>{
    const seed=request.seed !== undefined ? request.seed+i :
      (provider.id === pixelArt.provider || provider.id === 'device') ? Math.floor(Math.random() * 1e9) : undefined;
    return start(seed === undefined ? request : {...request,seed},provider,context,from,options?.id)
      .then(c=>{
        if (c.status === 'failed' && !options?.signal?.aborted) toast(c.error ?? 'That did not work.', {bad:true});
        return c;
      });
  });
}
export function pickUp(creation: Creation): Promise<Creation> | undefined { const provider = providerById(creation.provider); if (!provider) return undefined; if (!isOn(provider.id)) { askForSource(`Connect ${provider.name} again to collect this result.`, provider.id); return undefined; } return resume(creation, provider, contextOf(provider.id)); }

export const talkers = (): Provider[] => PROVIDERS.filter((p) =>
  p.chat && isOn(p.id) && (!textProvider.get() || textProvider.get() === p.id));
export const canChat = () => talkers().length > 0;
export async function chat(messages: ChatMessage[], tools: ChatTool[] = [], signal?: AbortSignal): Promise<ChatMessage> { const p = talkers()[0]; if (!p) { askForSetup('text'); throw new PlainError('Connect a text model first.'); } return p.chat!(messages, tools, sources.get()[p.id]?.chat || p.chatModel || '', { ...contextOf(p.id), ...(signal ? { signal } : {}) }); }

let begun = false;
/** Reads saved work, refreshes the connected sources and picks up jobs that were still running. */
export async function begin() {
  if (begun) return; begun = true; trouble.subscribe(() => { if (trouble.get()) toast(trouble.get(), { bad: true }); });
  await Promise.all([creations, trash, elements, boards, projects, projectTrash, flows, edits].map((s) => s.load()));
  await Promise.all(Object.entries(sources.get()).filter(([, s]) => s.on).map(([id]) => refresh(id).catch((e) => toast(`${providerById(id)?.name}: ${(e as Error).message}`, { bad: true }))));
  if (launcher) {
    const { token, origin } = launcher;
    // Reuse settings must find the video model after a fresh visit to Library.
    const clips = creations.items.get().filter(c => c.provider === 'device' && c.kind === 'video');
    const pairing = inspectDevice(token, origin, AbortSignal.timeout(12000), clips.length > 0 || /video|canvas/.test(location.hash))
      .then(status => applyDeviceStatus(token, status, origin))
      .catch(() => toast('The desktop launcher did not answer. Reopen it to check your local models.', { bad:true, href:'#/gpu', link:'Check setup' }));
    if (clips.some(c => c.handle)) await pairing;
  }
  for (const c of creations.items.get()) if ((c.status === 'waiting' || c.status === 'running') && !isRunning(c.id) && (isOn(c.provider) || !c.handle)) { const p = providerById(c.provider); if (p) void resume(c, p, contextOf(p.id)); }
}

/** A temporary local proposal. Only an accepted, masked composite belongs in the library. */
export function pairedImageEdit() {
  return isOn('device') && modelLists.get().device?.models.some(m => m.provider === 'device' && m.id === turbo);
}
export async function previewImageEdit(source: Blob, mask: Blob, instruction: string, signal: AbortSignal, onStatus: (text: string) => void, strength?: number) {
  if (strength !== undefined) {
    if (!pairedImageEdit()) throw new PlainError('Open GPU to check Z-Image Turbo on this computer.');
    return editSelection({ ...contextOf('device'), signal, onStatus },source,mask,instruction,strength);
  }
  const provider = providerById('comfyui')!;
  const model = LOCAL_MODELS.find(m => m.id === 'edit')!;
  if (!isOn(provider.id)) throw new PlainError('Connect ComfyUI to use an instruction.');
  const prompt = 'Edit the first image. The white area of the second image marks the editable region. Keep the composition, background and all other details fixed. ' + instruction.trim();
  const results = await provider.generate({ model, prompt, references: [{ blob: source }, { blob: mask }] },
    { ...contextOf(provider.id), signal, onStatus });
  const output = results.find(result => result.kind === 'image');
  if (!output) throw new PlainError('ComfyUI did not return an edited image.');
  return output.blob;
}
