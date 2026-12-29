/** Keep training and generation bound to the same base model. The local sampler
 * reuses the packaged freefield / Cheapsfield graph and existing canvas job client. */
import type { JobHandle, ProviderContext } from '@openhiggsfield/contracts';
import { call, callJson, download, FinalError, poll } from '../http.ts';
import { comfyui } from './comfyui.ts';
import { upload } from './fal.ts';
import { cancelPrompt, collectTraining, train, trainingOptions } from './training.ts';
import sampler from '../workflows/z-image.json';

export const turboBase = 'Z-Image Turbo';
const trainer = 'fal-ai/z-image-trainer';
const renderer = 'fal-ai/z-image/turbo/lora';
const queue = 'https://queue.fal.run/';
const local = (c: ProviderContext) => c.url.replace(/\/+$/, '');
export type IdentitySettings = {
  name: string; caption: string; steps: number; provider: 'comfyui' | 'fal'; checkpoint: string;
};
type TrainingInput = { files: File[]; archive?: Blob; authorized: boolean; family?: 'sdxl' | 'sd15' };
export type TrainedIdentity = IdentitySettings & { path: string };

function checkName(s: IdentitySettings) {
  if (!/^[\w-]{1,60}$/.test(s.name) || !s.caption.trim()) throw Error('Name this identity and add a short description.');
  if (!Number.isInteger(s.steps) || s.steps < 10 || s.steps > 2000) throw Error('Choose 10 to 2000 steps.');
  if (s.provider === 'fal' && (s.checkpoint !== turboBase || s.steps % 100 !== 0))
    throw Error('Use Z-Image Turbo with a multiple of 100 steps.');
}

function credentials(c: ProviderContext) {
  if (!c.key) throw Error('Connect your own fal key under Sources.');
  return { authorization: 'Key ' + c.key };
}

function validateHandle(h: JobHandle) {
  for (const url of [h.status, h.response, h.cancel]) {
    if (!url?.startsWith(queue)) throw Error('The saved job address is invalid. Check your fal history.');
  }
}

async function enqueue(c: ProviderContext, endpoint: string, body: Record<string, unknown>) {
  c.signal?.throwIfAborted();
  const response = await callJson('fal', queue + endpoint, { ...c, signal: AbortSignal.timeout(30000) }, { json: body, headers: credentials(c), paid: true });
  const handle = { status: response.status_url, response: response.response_url, cancel: response.cancel_url };
  validateHandle(handle);
  c.onAccepted?.(handle);
  return handle;
}

async function remoteResult(c: ProviderContext, h: JobHandle) {
  validateHandle(h);
  const headers = credentials(c);
  try {
    await poll('fal', c, 4, async () => {
      c.signal?.throwIfAborted();
      const state = await callJson('fal', h.status!, c, { headers });
      if (state.status === 'COMPLETED') {
        if (state.error) throw new FinalError('The job failed. Check your fal history for details.');
        return true;
      }
      c.onStatus?.(state.status === 'IN_QUEUE' ? 'Waiting in the fal queue' : 'Running on fal');
    }, 360);
    return await callJson('fal', h.response!, c, { headers });
  } catch (error) {
    if (!c.signal?.aborted) throw error;
    try { await call('fal', h.cancel!, { ...c, signal: AbortSignal.timeout(8000) }, { method: 'PUT', headers }); }
    catch { throw Error('Stopped waiting. Check your fal history before submitting again.'); }
    throw new FinalError('Stop requested. Check fal for any charges.');
  }
}

export async function trainIdentity(c: ProviderContext, s: IdentitySettings, input: TrainingInput) {
  checkName(s);
  if (!input.authorized) throw Error('Confirm you have permission to train this identity.');
  if (input.files.length < 10 || input.files.length > 30) throw Error('Choose 10 to 30 different portraits.');
  if (s.provider === 'comfyui') {
    const server = new URL(c.url);
    if (server.username || server.password || server.search || server.hash)
      throw Error('Use a training address without account details or query parameters.');
    if (!input.family) throw Error('Confirm the family of the training model.');
    const info = await callJson('ComfyUI', local(c) + '/view_metadata/checkpoints?' +
      new URLSearchParams({ filename: s.checkpoint }), c).catch(error => {
        if (c.signal?.aborted) throw error;
        return {}; // Checkpoints without optional ModelSpec metadata return 404.
      });
    const architecture = info?.['modelspec.architecture'];
    if (architecture && !(input.family === 'sdxl' ? /^stable-diffusion-xl-v1-base$/ : /^stable-diffusion-v1$/).test(architecture))
      throw Error('The selected file belongs to a different model family. Choose an SD 1.5 or SDXL base model.');
    return train(c, s.checkpoint, s.name, s.caption, s.steps, input.files);
  }
  credentials(c);
  if (!input.archive?.size) throw Error('Select the training pictures again.');
  if (!c.approveTransfer?.(trainer, 'Identity training · ' + s.steps + ' steps · ' + input.files.length +
      ' portraits (' + input.archive.size + ' bytes)\n' + s.caption)) throw Error('Cancelled before uploading.');
  const image_data_url = await upload({ blob: input.archive, name: 'portraits.zip' }, c);
  const job = await enqueue(c, trainer, { image_data_url, steps: s.steps, default_caption: s.caption, training_type: 'content' });
  return resumeIdentity(c, s, job);
}

export async function resumeIdentity(c: ProviderContext, s: IdentitySettings, job: JobHandle) {
  checkName(s);
  if (s.provider === 'comfyui') {
    if (!job.id) throw Error('No training job was saved.');
    return collectTraining(c, job.id, s.name, s.steps);
  }
  const path = (await remoteResult(c, job)).diffusers_lora_file?.url;
  if (typeof path !== 'string' || !path.startsWith('https://')) throw new FinalError('No weights were returned. Check your training result on fal.');
  return path;
}

export function matchAdapter(s: TrainedIdentity, files: string[]) {
  const name = s.path.replace(/^output\/loras\//, '');
  const stem = s.name + '_' + s.steps + '_steps_';
  const candidates = files.filter(path => {
    const file = path.split(/[\\/]/).pop()!;
    return file.startsWith(stem) && file.endsWith('.safetensors') && (name === stem.slice(0, -1) || file === name);
  });
  if (candidates.length !== 1) throw Error('Copy the saved identity file from output/loras to models/loras on your training server. Keep just one matching file, then try again.');
  return candidates[0]!;
}

export function identityGraph(checkpoint: string, adapter: string, prompt: string, strength: number) {
  const sample = sampler['57:3'].inputs;
  return {
    base: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: checkpoint } },
    identity: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['base', 0], lora_name: adapter, strength_model: strength } },
    positive: { class_type: 'CLIPTextEncode', inputs: { clip: ['base', 1], text: prompt } },
    negative: { class_type: 'CLIPTextEncode', inputs: { clip: ['base', 1], text: '' } },
    blank: { class_type: 'EmptyLatentImage', inputs: { width: 512, height: 512, batch_size: 1 } },
    sample: { class_type: 'KSampler', inputs: { ...sample, model: ['identity', 0], positive: ['positive', 0], negative: ['negative', 0],
      latent_image: ['blank', 0], seed: Math.floor(Math.random() * 2 ** 31), steps: 24, cfg: 6, sampler_name: 'euler', scheduler: 'normal' } },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0], vae: ['base', 2] } },
    save: { class_type: 'SaveImage', inputs: { images: ['decode', 0], filename_prefix: 'OpenHiggsfield/identity' } },
  };
}

export async function portrait(c: ProviderContext, s: TrainedIdentity, scene: string, strength: number) {
  checkName(s);
  if (!scene.trim() || !Number.isFinite(strength) || strength < 0.1 || strength > 1.5) throw Error('Describe a scene and choose an identity strength.');
  const prompt = s.caption + ', ' + scene.trim();
  if (s.provider === 'fal') {
    credentials(c);
    if (!s.path.startsWith('https://')) throw Error('Choose the original training result from fal.');
    if (!c.approveTransfer?.(renderer, 'Use ' + s.name + ' at strength ' + strength + '\n' + prompt)) throw Error('Cancelled before sending.');
    const job = await enqueue(c, renderer, { prompt, loras: [{ path: s.path, scale: strength }], output_format: 'png' });
    return collectPortrait(c, s.provider, job);
  }
  if (!(await trainingOptions(c)).includes(s.checkpoint)) throw Error('Restore the original training model before using this identity.');
  const node = (await callJson('ComfyUI', local(c) + '/object_info/LoraLoaderModelOnly', c)).LoraLoaderModelOnly;
  const names = node?.input?.required?.lora_name;
  const choices = Array.isArray(names?.[0]) ? names[0] : names?.[1]?.options;
  if (!Array.isArray(choices)) throw Error('Update your training server to load saved identities.');
  const promptGraph = identityGraph(s.checkpoint, matchAdapter(s, choices), prompt, strength);
  c.signal?.throwIfAborted();
  const job = await callJson('ComfyUI', local(c) + '/prompt', { ...c, signal: AbortSignal.timeout(30000) }, { json: { prompt: promptGraph, client_id: 'openhiggsfield' } });
  if (!job.prompt_id) throw Error('The training server did not accept this picture.');
  const handle = { id: String(job.prompt_id), kind: 'image' };
  c.onAccepted?.(handle);
  return collectPortrait(c, s.provider, handle);
}

export async function collectPortrait(c: ProviderContext, service: IdentitySettings['provider'], handle: JobHandle) {
  if (service === 'fal') {
    const result = await remoteResult(c, handle);
    const url = result.images?.[0]?.url;
    if (typeof url !== 'string' || !url.startsWith('https://') || result.has_nsfw_concepts?.[0])
      throw Error('No usable picture was returned. Check fal and revise the scene.');
    return download('fal', url, c);
  }
  if (!handle.id) throw Error('Could not find a saved portrait job.');
  try {
    const [result] = await comfyui.resume!(handle, c);
    if (!result?.blob.size) throw Error('The training server did not save a picture.');
    return result.blob;
  } catch (error) {
    if (c.signal?.aborted) await cancelPrompt(c, handle.id);
    throw error;
  }
}
