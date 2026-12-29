/**
 * ComfyUI on the user's own computer. The graphs in ../workflows use ComfyUI's built-in nodes only. They come from
 * freefield by neuregex (MIT) and Cheapsfield by dougliell (Apache-2.0). Talking to the server from a page follows
 * open-source-canvas by raph651 (MIT).
 */
import { PlainError, type GenerateRequest, type JobHandle, type MediaInput, type MediaKind, type MediaResult, type ModelSpec, type Provider, type ProviderContext } from '@openhiggsfield/contracts';
import { call, callJson, FinalError, poll } from '../http.ts';
import effects from '../workflows/effects-list.json';
import weights from '../workflows/weights.json';
import { fillWan, wanVace, wanEdit } from './wan-vace.ts';

const NAME = 'ComfyUI';
type Graph = Record<string, { class_type: string; inputs: Record<string, unknown> }>;
const GRAPHS = {
  'z-image': () => import('../workflows/z-image.json'), 'edit-1': () => import('../workflows/edit-1.json'), 'edit-2': () => import('../workflows/edit-2.json'), 'edit-3': () => import('../workflows/edit-3.json'),
  'video-0': () => import('../workflows/video-0.json'), 'video-1': () => import('../workflows/video-1.json'), 'video-2': () => import('../workflows/video-2.json'), cutout: () => import('../workflows/cutout.json'),
  upscale: () => import('../workflows/upscale.json'), 'upscale-video': () => import('../workflows/upscale-video.json'), effects: () => import('../workflows/effects.json'), swap: () => import('../workflows/swap.json'),
} as const;
type GraphId = keyof typeof GRAPHS;

const SIZES: Record<string, [number, number]> = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [1024, 1024], '4:3': [1152, 864], '3:4': [864, 1152], '21:9': [1536, 640] };
/** Video graphs need sides that divide by 32, and far fewer pixels. */
const CLIP: Record<string, [number, number]> = { '16:9': [768, 448], '9:16': [448, 768], '1:1': [576, 576], '4:3': [704, 512], '3:4': [512, 704], '21:9': [896, 384] };
const slot = (accept: MediaKind, required: boolean, max = 1) => ({ key: accept, accept, max, required, list: max > 1 });
const spec = (id: string, name: string, maker: string, output: MediaKind, about: string, more: Partial<ModelSpec>): ModelSpec => ({ id, provider: 'comfyui', name, maker, output, about, promptRequired: false, extras: [], slots: {}, ...more });
const aspect = { key: 'aspect', values: Object.keys(SIZES), initial: '16:9' };

export const LOCAL_MODELS: ModelSpec[] = [
  spec('z-image', 'Z-Image Turbo', 'Tongyi', 'image', 'Fast pictures from text. About 12 GB of files.', { promptKey: 'text', promptRequired: true, aspect, seed: 'seed' }),
  spec('edit', 'Qwen Image Edit 2511', 'Qwen', 'image', 'Changes a picture as you describe, with up to three pictures to work from. About 31 GB of files.', { promptKey: 'text', promptRequired: true, seed: 'seed', slots: { references: slot('image', true, 3) } }),
  wanVace, wanEdit,
  spec('video', 'LTX 2.5', 'Lightricks', 'video', 'Video with sound from text, a start frame, or a start and end frame. Needs about 16 GB of graphics memory. LTX community licence.', { promptKey: 'text', promptRequired: true, aspect, duration: { key: 'seconds', values: ['3', '4', '5', '6', '8', '10'], initial: '5' }, seed: 'seed', sound: 'audio', slots: { start: slot('image', false), end: slot('image', false) } }),
  spec('lip-sync', 'LTX 2.5 lip sync', 'Lightricks', 'video', 'Animate a portrait with a recording on ComfyUI.', {
    promptKey: 'text', aspect, duration: { key: 'seconds', values: ['3', '5', '8', '10'], initial: '5' }, seed: 'seed',
    slots: { start: slot('image', true), audio: slot('audio', true) }
  }),
  spec('effects', 'Wan 2.1 effects', 'Wan', 'video', 'Turns a photo into a short effect clip, with one small add-on file per effect.', { promptKey: 'text', aspect: { key: 'aspect', values: ['9:16', '16:9', '1:1'], initial: '9:16' }, duration: { key: 'seconds', values: ['3', '5'], initial: '5' }, seed: 'seed', slots: { start: slot('image', true) }, extras: [{ key: 'effect', label: 'Effect', values: effects.map((e) => e.id), initial: 'cakeify', labels: Object.fromEntries(effects.map((e) => [e.id, e.name])) }] }),
  spec('swap', 'Character swap', 'Wan SCAIL-2', 'video', 'Puts your character into a clip in place of the person there. Works on the first 81 frames.', { promptKey: 'text', seed: 'seed', slots: { references: slot('image', true), video: slot('video', true) } }),
  spec('upscale', 'SeedVR2 upscale', 'ByteDance', 'image', 'Makes a picture 2 or 4 times bigger and restores detail.', { seed: 'seed', slots: { references: slot('image', true) }, extras: [{ key: 'scale', label: 'Scale', values: ['2', '4'], initial: '2' }] }),
  spec('upscale-video', 'SeedVR2 video upscale', 'ByteDance', 'video', 'Doubles the size of a clip.', { seed: 'seed', slots: { video: slot('video', true) } }),
  spec('cutout', 'BiRefNet cutout', 'ZhengPeng7', 'image', 'Removes the background and keeps fine edges.', { slots: { references: slot('image', true) } }),
];

type Send = (media: MediaInput | undefined) => Promise<string>;
const set = (graph: Graph, node: string, field: string, value: unknown) => { const target = graph[node]; if (!target) throw new PlainError('This ComfyUI workflow is not complete.'); target.inputs[field] = value; };

/** Fills one of the graphs with what the user asked for. */
export async function fill(request: GenerateRequest, send: Send, load: (id: GraphId) => Promise<Graph> = async (id) => structuredClone((await GRAPHS[id]()).default) as unknown as Graph): Promise<Graph> {
  const { model } = request; const text = request.prompt.trim(); const seed = request.seed ?? Math.floor(Math.random() * 2 ** 31); const ratio = request.aspect ?? model.aspect?.initial ?? '16:9';
  const refs = request.references?.length ? request.references : request.start ? [request.start] : [];
  switch (model.id) {
    case 'z-image': { const g = await load('z-image'); const [w, h] = SIZES[ratio] ?? SIZES['16:9']!; set(g, '57:27', 'text', text); set(g, '57:13', 'width', w); set(g, '57:13', 'height', h); set(g, '57:3', 'seed', seed); return g; }
    case 'edit': { const count = Math.min(3, Math.max(1, refs.length)); const g = await load(`edit-${count}` as GraphId); set(g, '100', 'value', text); set(g, '7', 'seed', seed); for (let i = 0; i < count; i++) set(g, String(10 + i), 'image', await send(refs[i])); return g; }
    case 'wan-vace': case 'wan-vace-edit': return fillWan(await load('effects'), request, seed, send);
    case 'video': {
      const start = request.start ?? request.references?.[0]; const g = await load(start && request.end ? 'video-2' : start ? 'video-1' : 'video-0'); const [w, h] = CLIP[ratio] ?? CLIP['16:9']!;
      const frames = Math.round((Number(request.duration ?? 5) * 24) / 8) * 8 + 1;
      set(g, '100', 'value', text); set(g, '17', 'noise_seed', seed); set(g, '6', 'width', w); set(g, '6', 'height', h); set(g, '6', 'length', frames); set(g, '15', 'frames_number', frames);
      if (request.sound === false) { delete g['25']!.inputs.audio; delete g['24']; }
      if (start) set(g, '10', 'image', await send(start)); if (start && request.end) set(g, '30', 'image', await send(request.end)); return g;
    }
    case 'lip-sync': {
      const g = await load('video-1');
      const seconds = Number(request.duration ?? 5);
      const [width, height] = CLIP[ratio] ?? CLIP['16:9']!;
      set(g, '6', 'width', width); set(g, '6', 'height', height); set(g, '6', 'length', seconds * 24 + 1);
      set(g, '10', 'image', await send(request.start));
      set(g, '17', 'noise_seed', seed);
      set(g, '100', 'value', 'A person speaking directly to the camera, clear mouth movements synchronized with the voice. ' + text);
      g.voice = { class_type: 'LoadAudio', inputs: { audio: await send(request.audio) } };
      g.trim = { class_type: 'TrimAudioDuration', inputs: { audio: ['voice', 0], start_index: 0, duration: seconds } };
      g.encode = { class_type: 'LTXVAudioVAEEncode', inputs: { audio: ['trim', 0], audio_vae: ['14', 0] } };
      g.mask = { class_type: 'SolidMask', inputs: { value: 0, width: 64, height: 64 } };
      g['15'] = { class_type: 'SetLatentNoiseMask', inputs: { samples: ['encode', 0], mask: ['mask', 0] } };
      set(g, '25', 'audio', ['trim', 0]);
      delete g['24'];
      return g;
    }
    case 'effects': {
      const g = await load('effects'); const effect = effects.find((e) => e.id === (request.extras?.effect ?? 'cakeify')) ?? effects[0]!; const [w, h] = ratio === '16:9' ? [832, 480] : ratio === '1:1' ? [624, 624] : [480, 832];
      set(g, 'ff_effect', 'lora_name', effect.file); set(g, '6', 'text', effect.text.replaceAll('{subject}', 'the subject of the photo').replaceAll('{details}', text).trim());
      set(g, '50', 'width', w); set(g, '50', 'height', h); set(g, '50', 'length', request.duration === '3' ? 49 : 81); set(g, '3', 'seed', seed); set(g, '52', 'image', await send(request.start ?? refs[0])); return g;
    }
    case 'swap': { const g = await load('swap'); set(g, '213:3', 'text', text || 'The person moves exactly as in the original clip.'); set(g, '213:19', 'noise_seed', seed); set(g, '30', 'image', await send(refs[0])); set(g, '155', 'file', await send(request.video)); return g; }
    case 'upscale': { const g = await load('upscale'); set(g, '66:57', 'resize_type.multiplier', Number(request.extras?.scale ?? 2)); set(g, '66:54', 'seed', seed); set(g, '1', 'image', await send(refs[0])); return g; }
    case 'upscale-video': { const g = await load('upscale-video'); set(g, '66:54', 'seed', seed); set(g, '73', 'file', await send(request.video)); return g; }
    case 'cutout': { const g = await load('cutout'); set(g, '17', 'image', await send(refs[0])); return g; }
    default: throw new PlainError(`${NAME} has no workflow called ${model.name}.`);
  }
}

const base = (c: ProviderContext) => { const url = c.url.trim().replace(/\/+$/, ''); if (!/^https?:\/\/[^/]+/.test(url)) throw new PlainError('Set the address of your ComfyUI server first, such as http://127.0.0.1:8188.'); return url; };
const HELP = ' Use the local helper or allow only the studio origin in ComfyUI.';

const isWeight = (name: string) => /\.(safetensors|ckpt|pt|pth|gguf)$/.test(name);
function fileChoices(node: any, field: string): string[] | undefined {
  const input = node?.input;
  const definition = input?.required?.[field] ?? input?.optional?.[field];
  const list: unknown = Array.isArray(definition?.[0]) ? definition[0] : definition?.[1]?.options;
  return Array.isArray(list) ? list.filter(name => typeof name === 'string') : undefined;
}
const findFile = (choices: string[], value: string) => choices.find(name => name.split(/[\\/]/).pop() === value);

/** Points each loader at the file as this server names it, folders included, and says what is missing. */
export function matchFiles(graph: Graph, known: Record<string, any>): string[] {
  const missing: string[] = [];
  for (const node of Object.values(graph)) for (const [field, value] of Object.entries(node.inputs)) {
    if (typeof value !== 'string' || !isWeight(value)) continue;
    const list = fileChoices(known[node.class_type], field);
    if (!list) continue;
    const here = findFile(list, value);
    if (here) node.inputs[field] = here; else missing.push(value);
  }
  return [...new Set(missing)];
}
interface Weight { folder: string; gb: number; license: string; page: string }
export const whereToGet = (file: string): Weight | undefined => (weights as Record<string, Weight>)[file];


/** Inspect a bundled default graph without uploading media, starting a job or requesting a download. */
export async function inspectWorkflow(model: ModelSpec, context?: ProviderContext) {
  const graph = await fill({ model, prompt: '', seed: 0 }, async () => 'preview');
  const classes = [...new Set(Object.values(graph).map(node => node.class_type))];
  const known = context ? await nodeInfo(classes, context) : {};
  const unknown = context ? classes.filter(name => !known[name]) : [];
  const files = new Map<string, { name: string; status: 'installed' | 'missing' | 'unknown'; source?: Weight }>();
  for (const node of Object.values(graph)) {
    for (const [field, value] of Object.entries(node.inputs)) {
      if (typeof value !== 'string' || !isWeight(value)) continue;
      const choices = fileChoices(known[node.class_type], field);
      const status = !choices ? 'unknown' : findFile(choices, value) ? 'installed' : 'missing';
      if (files.get(value)?.status === 'missing') continue;
      files.set(value, { name: value, status, source: whereToGet(value) });
    }
  }
  return { nodes: classes.length, unknown, files: [...files.values()] };
}

async function nodeInfo(classes: string[], context: ProviderContext): Promise<Record<string, any>> {
  const url = base(context);
  const entries = await Promise.all(classes.map(async name => {
    const answer = await callJson(NAME, url + '/object_info/' + encodeURIComponent(name), context).catch((error) => {
      if (context.signal?.aborted) throw error;
      return {};
    });
    return [name, answer?.[name]];
  }));
  return Object.fromEntries(entries);
}

export async function inspectComputer(context: ProviderContext) {
  const stats = await callJson(NAME, base(context) + '/system_stats', context);
  if (!Array.isArray(stats?.devices)) throw new PlainError('ComfyUI did not report any device information.');
  const bytes = (value: unknown) => typeof value === 'number' && value >= 0 && Number.isFinite(value) ? value : undefined;
  return (stats.devices as Record<string, unknown>[]).map(device => ({
    name: typeof device?.name === 'string' ? device.name : 'Computer',
    total: bytes(device?.vram_total), free: bytes(device?.vram_free),
  }));
}

async function collect(h: JobHandle, c: ProviderContext): Promise<MediaResult[]> {
  if (!h.id) throw new FinalError('The saved job is missing its number.');
  try {
    c.signal?.throwIfAborted();
    return await readResult(h, c);
  } catch (error) {
    if (h.kind !== 'video' || !c.signal?.aborted) throw error;
    const cancel = { ...c, signal: AbortSignal.timeout(12000) };
    const url = base(cancel);
    try {
      // Delete this job if queued, then check whether it was already running.
      // Never send a global interruption or clear the queue.
      await call(NAME, url + '/queue', cancel, { json: { delete: [h.id] } });
      const queue = await callJson(NAME, url + '/queue', cancel);
      if (!Array.isArray(queue.queue_running) || !Array.isArray(queue.queue_pending) ||
          queue.queue_pending.some((item: unknown[]) => item[1] === h.id)) throw Error();
      if (queue.queue_running.some((item: unknown[]) => item[1] === h.id))
        await call(NAME, url + '/interrupt', cancel, { json: { prompt_id: h.id } });
    } catch {
      throw new PlainError('Stopped waiting. Check the local queue to see if the clip is still running.');
    }
    throw new FinalError('Stop requested for this clip.');
  }
}

async function readResult(h: JobHandle, c: ProviderContext): Promise<MediaResult[]> {
  const url = base(c); const id = encodeURIComponent(h.id ?? '');
  const entry = await poll(NAME, c, 2, async () => {
    const found = (await callJson(NAME, `${url}/history/${id}`, c))[h.id ?? ''];
    if (!found) { c.onStatus?.('In the queue or running'); return undefined; }
    if (found.status?.status_str === 'error') { const cause = (found.status.messages ?? []).find((m: any) => m[0] === 'execution_error')?.[1]; throw new FinalError(`${NAME} stopped at ${cause?.node_type ?? 'one step'}: ${String(cause?.exception_message ?? 'unknown reason').trim().slice(0, 300)}`); }
    return found.outputs && Object.keys(found.outputs).length ? found : undefined;
  }, 120);
  const kind = (h.kind ?? 'image') as MediaKind; const files = Object.values(entry.outputs as Record<string, any>).flatMap((o) => [...(o.videos ?? []), ...(o.gifs ?? []), ...(o.images ?? []), ...(o.audio ?? [])]).filter((f: any) => f.type !== 'temp');
  const wanted = files.filter((f: any) => (/\.(mp4|webm|mov|mkv)$/i.test(f.filename) ? 'video' : /\.(mp3|wav|flac|opus|ogg)$/i.test(f.filename) ? 'audio' : 'image') === kind);
  if (!wanted.length) throw new PlainError(`${NAME} finished but saved no ${kind}.`);
  return Promise.all(wanted.map(async (f: any) => ({ kind, blob: await (await call(NAME, `${url}/view?${new URLSearchParams({ filename: f.filename, subfolder: f.subfolder ?? '', type: f.type ?? 'output' })}`, c)).blob() })));
}

export const comfyui: Provider = {
  id: 'comfyui', name: NAME, about: 'Open models on your own graphics card. Free, private, and works without internet once the files are there.', needs: 'url', local: true, inBrowser: true, defaultUrl: 'http://127.0.0.1:8188', makes: ['image', 'video'],
  async models(c) { try { await callJson(NAME, `${base(c)}/system_stats`, c); } catch (error) { if (error instanceof PlainError && error.message.startsWith('Could not reach')) throw new PlainError(`Could not reach ${NAME} at ${base(c)}.${HELP}`); throw error; } return LOCAL_MODELS; },
  async generate(request, c) {
    const url = base(c); c.onStatus?.('Preparing the workflow');
    const send: Send = async (media) => {
      if (!media) throw new PlainError(`${request.model.name} needs a file to work from.`);
      const form = new FormData(); const ending = (media.blob.type.split('/')[1] ?? 'png').replace('jpeg', 'jpg').replace(/;.*/, '').replace(/^mpeg$/, 'mp3').replace(/^x-wav$/, 'wav'); form.append('image', media.blob, `openhiggsfield-${crypto.randomUUID()}.${ending}`);
      const saved = await callJson(NAME, `${url}/upload/image`, c, { body: form }); return saved.subfolder ? `${saved.subfolder}/${saved.name}` : saved.name;
    };
    const graph = await fill(request, send); const classes = [...new Set(Object.values(graph).map((n) => n.class_type))];
    const known = await nodeInfo(classes, c);
    const unknown = classes.filter((name) => !known[name]); if (unknown.length) throw new PlainError(`This ${NAME} does not have ${unknown.join(', ')}. Update it to the newest version.`);
    const missing = matchFiles(graph, known); if (missing.length) throw new PlainError(`${NAME} is missing ${missing.map((f) => { const w = whereToGet(f); return w ? `${f} (${w.gb} GB, put it in models/${w.folder}, from ${w.page})` : f; }).join('; ')}`);
    c.signal?.throwIfAborted();
    // Keep the video acceptance response so a stop during submit can target this ID.
    const submit = request.model.output === 'video' ? { ...c, signal: AbortSignal.timeout(90000) } : c;
    const job = await callJson(NAME, `${url}/prompt`, submit, { json: { prompt: graph, client_id: 'openhiggsfield' } });
    if (!job.prompt_id) throw new PlainError(`${NAME} did not accept the workflow.`);
    const handle = { id: String(job.prompt_id), kind: request.model.output }; c.onAccepted?.(handle); return collect(handle, c);
  },
  resume: collect,
};
