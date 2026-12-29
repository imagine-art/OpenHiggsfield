import { PlainError, type Provider, type ProviderContext, type ModelSpec } from '@openhiggsfield/contracts';
import { callJson, FinalError, fromBase64, poll, toDataUrl } from '../http.ts';
import { mediaConflict } from '../spec.ts';

export interface DeviceChoice {
  id: string; name: string; url: string; license: string; gb: number; installed: boolean;
}
export interface Device {
  gpu: string; memoryGB: number; vramGB: number; diskGB: number | null; reason: string;
  comfy: boolean; installing: boolean; progress: number; error?: string; models: string[];
  recommendation: DeviceChoice | null;
  manualOptions?: DeviceChoice[];
  providers?: string[];
  preferredProvider?: 'fal' | 'replicate' | 'imagineart';
  video?: VideoChoice;
  desktop?: 'start' | 'install' | 'opening' | 'manual' | 'restart';
}
export interface VideoChoice {
  model: string; name: string; license: string; gb: number;
  installed: boolean; ready: boolean; canInstall: boolean; reason?: string;
  variant?: 'standard' | 'compact';
  supportsReference?: boolean;
  referenceMode?: 'guide' | 'first-frame' | 'none';
}
export const wan: ModelSpec = {
  id: 'wan-t2v', provider: 'device', name: 'Wan 2.1 VACE 1.3B', maker: 'Wan', output: 'video',
  about: 'Short silent clips on this computer. One optional reference guides the appearance. Up to 4 MB, PNG, JPEG or WebP.',
  promptKey: 'prompt', promptRequired: true, promptMax: 2000, seed: 'seed',
  duration: { key: 'seconds', values: ['3', '4', '5'], initial: '3' },
  aspect: { key: 'ratio', values: ['16:9', '9:16', '1:1'], initial: '16:9' },
  extras: [], slots: { references: { key: 'images', accept: 'image', max: 1, list: true, required: false } }
};
export const isWan = (video?: VideoChoice): video is VideoChoice =>
  !!video && video.model === wan.id && video.license === 'Apache-2.0' &&
  Number.isFinite(video.gb) && video.gb > 0 &&
  (video.variant === 'compact' ? video.name === wan.name + ' · Compact'
    : (!video.variant || video.variant === 'standard') && video.name === wan.name);

function videoModel(video: VideoChoice): ModelSpec {
  const model = { ...wan, name: video.name };
  // Older standard launchers already accepted one guide. Compact needs an explicit first-frame capability.
  if (video.variant !== 'compact' && video.supportsReference !== false &&
      (video.referenceMode === undefined || video.referenceMode === 'guide')) return model;
  if (video.variant === 'compact' && video.supportsReference === true && video.referenceMode === 'first-frame') {
    return {
      ...model, slots: { start: { ...wan.slots.references! } },
      about: 'Short silent clips on this computer. Add one optional first frame as a PNG, JPEG or WebP up to 4 MB.'
    };
  }
  return {
    ...model, slots: {},
    about: 'Text only on this computer. Describe the action for a short silent clip. Choose another model to use a picture.'
  };
}

export const turbo = 'Z-Image Turbo';
export const isTurbo = (choice?: DeviceChoice | null) =>
  choice?.id === 'z-image' && choice.name === turbo && choice.license === 'Apache-2.0';

/** Exact native dimensions. The paired runner only lifts the 512 px draft
 * ceiling when the user explicitly selects full quality. */
export function turboSize(aspect = '1:1', resolution = 'draft') {
  const square = aspect === '1:1';
  const portrait = aspect === '3:4' || aspect === '9:16';
  const long = resolution === 'full' ? (square ? 768 : 1024) : 512;
  const short = square ? long : long * (aspect === '3:4' || aspect === '4:3' ? 3/4 : 9/16);
  return {width:portrait ? short : long, height:portrait ? long : short};
}

const address = 'http://127.0.0.1:8789';
export function deviceRequest(c: ProviderContext, path: string, json?: object, paid = false) {
  const origin = c.url || address;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || new URL(origin).origin !== origin) {
    throw new Error('The local runner must be on this computer.');
  }
  const fetchLocal: typeof fetch = (input, init) => (c.fetch ?? fetch)(input, { ...init, redirect: 'error', credentials: 'omit' });
  return callJson('the local runner', origin + path, { ...c, fetch: fetchLocal }, {
    headers: { Authorization: 'Bearer ' + c.key }, ...(json && { json }), paid
  });
}
const request = deviceRequest;
const videoRequest = (context: ProviderContext, action: string, data: object = {}) =>
  request(context, '/local-video', { action, model: wan.id, ...data });
export async function inspectDevice(key: string, url = '', signal?: AbortSignal, video = false): Promise<Device> {
  const context = { key, url, signal };
  const status: Device = await request(context, '/status');
  if (!video || !status.comfy || status.installing) return status;
  // Older launchers can still supply pictures even when they do not know about video.
  const report = await videoRequest(context, 'inspect').catch(() => undefined);
  signal?.throwIfAborted();
  return isWan(report) ? { ...status, video: report } : status;
}
/** Only called by the launcher's explicit Start button. */
export async function startDesktop(key: string, url: string, signal: AbortSignal) {
  const next = await request({ key, url, signal }, '/start-comfy', {});
  if (next?.desktop !== 'opening') throw Error('Open ComfyUI Desktop and check again.');
}
/** Local-only masked image request. The editor pads both inputs to the same 512 px square. */
export async function editSelection(context: ProviderContext, source: Blob, mask: Blob, prompt: string, strength: number) {
  if (!context.key || !context.url) throw new PlainError('Open the paired studio to edit this picture.');
  if (!prompt.trim() || prompt.length > 2000) throw new PlainError('Describe the edited area in up to 2,000 characters.');
  if (!Number.isFinite(strength) || strength < .01 || strength > 1) throw new PlainError('Choose a strength from 1 to 100%.');
  if (![source,mask].every(file=>file.type === 'image/png' && file.size > 0 && file.size <= 4 * 2 ** 20))
    throw new PlainError('Choose a smaller image and draw a new selection.');
  context.signal?.throwIfAborted();
  const [image,selection] = await Promise.all([toDataUrl(source),toDataUrl(mask)]);
  context.signal?.throwIfAborted();
  context.onStatus?.('Redrawing the selection on this computer…');
  const reply = await request(context, '/generate', {
    provider:'comfyui', model:turbo, prompt:prompt.trim(), width:512, height:512, image, mask:selection, strength
  });
  const data = typeof reply?.image === 'string' && /^data:(image\/(?:png|jpeg|webp));base64,([a-zA-Z0-9+/]+=*)$/.exec(reply.image);
  if (!data) throw new PlainError('No edited picture came back. Check ComfyUI and try again.');
  return fromBase64(data[2]!,data[1]!);
}
export function installModel(key: string, id: string, url = '', mode: 'automatic' | 'manual' | 'legacy' = 'automatic') {
  if (id === 'z-image') return request({ key, url }, '/install', { id });
  if (id === wan.id) return videoRequest({ key, url }, 'install');
  if (mode === 'automatic') throw Error('Choose a model manually and review its license first.');
  return request({ key, url }, '/install', { id, acceptLicense: true, ...(mode === 'manual' && { manual: true }) });
}

export function deviceModels(s: Device): ModelSpec[] {
  const names = s.models.slice().sort((a,b) => Number(b === s.recommendation?.name) - Number(a === s.recommendation?.name));
  const images = names.map((name): ModelSpec => ({
    id: name, provider: 'device', name, maker: 'ComfyUI', output: 'image',
    about: name === turbo ? 'Local image generation and variations · Apache-2.0' : 'Manual checkpoint · Review the model’s use restrictions.',
    promptKey: 'prompt', promptRequired: true, seed: 'seed',
    aspect: { key: 'aspect', values: name===turbo ? ['1:1','4:3','3:4','16:9','9:16'] : ['1:1','16:9','9:16'], initial: '1:1' },
    ...(name===turbo && {resolution:{ key:'quality', values:['draft','full'], initial:'draft', labels:{ draft:'Draft', full:'Full' } }}),
    extras: [], slots: { references: { key: 'image', accept: 'image', max: 1, list: false, required: false } }
  }));
  if (isWan(s.video) && s.video.ready && s.video.installed && s.comfy && !s.installing) {
    images.push(videoModel(s.video));
  }
  return images;
}

async function collectVideo(id: string, context: ProviderContext) {
  try {
    context.signal?.throwIfAborted();
    context.onStatus?.('Making your video on this computer');
    return await poll('the local video runner', context, 2, async () => {
      const result = await videoRequest(context, 'status', { id });
      if (result.state === 'pending') return;
      if (result.state === 'failed') throw new FinalError(result.reason || 'Try a shorter clip.');
      if (result.state !== 'completed' || typeof result.video !== 'string' || !result.video.startsWith('data:video/mp4;base64,'))
        throw new FinalError('The local runner did not return an MP4. Check the video queue.');
      const blob = fromBase64(result.video.slice('data:video/mp4;base64,'.length), 'video/mp4');
      if (await blob.slice(4, 8).text() !== 'ftyp') throw new FinalError('The video file is incomplete.');
      return [{ kind: 'video' as const, blob }];
    }, 90);
  } catch (error) {
    if (!context.signal?.aborted) throw error;
    const stop = await videoRequest({ ...context, signal: AbortSignal.timeout(12000) }, 'cancel', { id }).catch(() => undefined);
    if (stop?.state !== 'cancelled') throw new PlainError('Check the ComfyUI queue. The clip may still be running.');
    throw new FinalError('Stopped.');
  }
}

export const device: Provider = {
  id: 'device', name: 'Model setup', needs: 'runner', local: true, inBrowser: true,
  about: 'Choose an image or video model for this computer.', makes: ['image', 'video'],
  async models(c) {
    const status = await request(c, '/status');
    return deviceModels({ ...status, video: await videoRequest(c, 'inspect').catch(() => undefined) });
  },
  async resume(handle, c) {
    if (handle.model !== wan.id || !handle.id) throw new FinalError('The saved job is missing its clip number.');
    return collectVideo(handle.id, c);
  },
  async generate({ model, prompt, aspect, seed, references, start, end, video, audio, duration, resolution }, c) {
    const ref = references?.[0];
    if (model.id === wan.id) {
      const ratio = aspect ?? wan.aspect!.initial!;
      const seconds = duration ?? wan.duration!.initial!;
      const number = seed ?? Math.floor(Math.random() * 2 ** 31);
      if (!wan.aspect!.values.includes(ratio) || !wan.duration!.values.includes(seconds))
        throw new PlainError('Choose a supported shape and a length of 3 to 5 seconds.');
      if (!prompt.trim() || prompt.length > 2000) throw new PlainError('Write a prompt of up to 2,000 characters.');
      if (!Number.isInteger(number) || number < 0 || number > 2147483647) throw new PlainError('Choose a whole seed from 0 to 2147483647.');
      const conflict = mediaConflict(model, { start, end, video, audio, references });
      if (conflict) throw new PlainError(conflict);
      const picture = start ?? ref;
      if ((references?.length && !picture) || (picture && (!/^image\/(jpeg|png|webp)$/.test(picture.blob.type) || !picture.blob.size || picture.blob.size > 4 * 2 ** 20)))
        throw new PlainError('Choose one PNG, JPEG or WebP reference of up to 4 MB.');
      c.signal?.throwIfAborted();
      const media = picture ? { images: [await toDataUrl(picture.blob)] } : {};
      c.signal?.throwIfAborted();
      c.onStatus?.('Sending your clip to this computer');
      // Keep the acceptance response so that Stop can target this specific job.
      const reply = await videoRequest({ ...c, signal: AbortSignal.timeout(90000) }, 'submit', {
        prompt, seed: number, ratio, seconds: Number(seconds), ...media
      });
      if (typeof reply.id !== 'string' || !/^[\w-]{1,128}$/.test(reply.id)) throw new PlainError('The clip was not accepted. Check the local queue.');
      c.onAccepted?.({ id: reply.id, model: wan.id });
      return collectVideo(reply.id, c);
    }
    if (model.id === turbo && ((resolution && !['draft','full'].includes(resolution)) ||
      (aspect && !model.aspect?.values.includes(aspect)))) throw new PlainError('Choose a listed shape and quality.');
    const dimensions = model.id === turbo ? turboSize(aspect,resolution) :
      {width:aspect==='9:16'?576:1024,height:aspect==='16:9'?576:1024};
    const result = await request(c, '/generate', {
      provider: 'comfyui', model: model.id, prompt, seed, ...dimensions,
      ...(model.id===turbo && resolution==='full' && {quality:'full'}),
      ...(ref && { image: await toDataUrl(ref.blob) })
    });
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(result.image)) throw Error('No image received.');
    return [{ kind: 'image', blob: await (await fetch(result.image)).blob() }];
  }
};
