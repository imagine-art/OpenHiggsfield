import { ModelVersion, TripoClient, TripoTaskError, TripoAPIError } from '@vastai/tripo-sdk';
import { picture } from '../../kit/media.ts';
import type { Asset } from './project.ts';

export const views = ['front', 'left', 'back', 'right'] as const;
export type Angle = typeof views[number];
export type Photos = Partial<Record<Angle, Asset>>;
type Status = (stage: string) => void;

const helper = () => {
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(location.origin)) throw Error('Use the local studio to run TripoSR.');
  const port = import.meta.env.DEV ? import.meta.env.VITE_HELPER_PORT ?? '4747' : location.port || '80';
  return 'http://' + location.hostname + ':' + port + '/api/model3d';
};

export async function ready(signal: AbortSignal) {
  const response = await fetch(helper() + '?setup', { method: 'POST', signal, redirect: 'error' });
  if (!response.ok || !(await response.json()).ready) throw Error('Follow the TripoSR setup steps in Advanced, then check again.');
}

/** Read complete stage lines even across packet boundaries, then keep the GLB bytes untouched. */
export async function readOutput(stream: ReadableStream<Uint8Array>, report: Status): Promise<Blob> {
  const reader = stream.getReader(), decoder = new TextDecoder();
  const blocks: Uint8Array<ArrayBuffer>[] = [];
  let line = '', size = 0, received = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      let data = part.value;
      while (!size && data.length) {
        const end = data.indexOf(10);
        line += decoder.decode(end < 0 ? data : data.subarray(0, end), { stream: end < 0 });
        if (line.length > 8192) throw Error('The local studio sent an unreadable progress update.');
        if (end < 0) break;
        data = data.subarray(end + 1);
        const event = JSON.parse(line);
        line = '';
        if (event.error) throw Error(event.error);
        if (typeof event.stage === 'string') report(event.stage);
        else if (Number.isSafeInteger(event.size) && event.size > 0 && event.size <= 80_000_000) size = event.size;
        else throw Error('The local studio did not send a valid file size.');
      }
      if (size && data.length) {
        received += data.length;
        if (received > size) throw Error('The local 3D file was larger than expected. Try again.');
        blocks.push(data.slice());
      }
    }
    if (!size || size !== received) throw Error('The local 3D file was incomplete. Try again.');
    return new Blob(blocks, { type: 'model/gltf-binary' });
  } finally {
    await Promise.allSettled([reader.cancel()]); // Already finished or broken: nothing left to stop.
    reader.releaseLock();
  }
}

async function photoPNG(asset: Asset, neutral: boolean): Promise<Blob> {
  const image = await picture(asset.blob);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, (neutral ? 870 : 1536) / Math.max(image.width, image.height));
    const w = Math.max(1, Math.round(scale * image.width)), h = Math.max(1, Math.round(scale * image.height));
    canvas.width = neutral ? 1024 : w;
    canvas.height = neutral ? 1024 : h;
    const ctx = canvas.getContext('2d')!;
    if (neutral) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 1024, 1024);
    }
    ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      file => file ? resolve(file) : reject(Error('Choose a different picture.')), 'image/png',
    ));
  } finally { image.close(); }
}

export async function reconstruct(photo: Asset, detail: string, signal: AbortSignal, report: Status) {
  report('Preparing your picture');
  const image = await photoPNG(photo, true);
  const response = await fetch(helper() + '?detail=' + encodeURIComponent(detail), {
    method: 'POST', signal, body: image, headers: { 'content-type': 'image/png' }, redirect: 'error',
  });
  if (!response.ok || !response.body) {
    const result = await response.json().catch(() => ({}));
    throw Error(result.error || 'Open the local studio and check TripoSR in Advanced.');
  }
  return readOutput(response.body, report);
}

export interface TripoJob {
  prompt?: string;
  photos: Photos;
  textured: boolean;
  faceLimit: number;
  resume?: string;
}

export async function cloud(
  key: string, job: TripoJob, signal: AbortSignal, report: Status, remember: (id: string) => void,
) {
  const client = new TripoClient({
    apiKey: key.trim(), retries: 0,
    fetch: (input, options) => fetch(input, {
      ...options, credentials: 'omit', redirect: 'error',
      signal: options?.signal ? AbortSignal.any([signal, options.signal]) : signal,
    }),
  });
  const options = { texture: job.textured, face_limit: job.faceLimit, model: ModelVersion.H3_1 };
  let id = job.resume;
  try {
    if (!id) {
      if (job.prompt?.trim()) {
        report('Sending your description to Tripo');
        id = await client.textToModel({ ...options, prompt: job.prompt.trim() });
      } else {
        if (!job.photos.front) throw Error('Choose a front view first.');
        const uploaded: Partial<Record<Angle, string>> = {};
        for (const view of views) {
          const asset = job.photos[view];
          if (!asset) continue;
          signal.throwIfAborted();
          report('Sending the ' + view + ' view to Tripo');
          const png = await photoPNG(asset, false);
          uploaded[view] = (await client.uploadFile(png, { filename: view + '.png' })).file_token;
        }
        signal.throwIfAborted();
        report('Starting 3D generation');
        id = Object.keys(uploaded).length === 1
          ? await client.imageToModel({ ...options, input: uploaded.front! })
          : await client.multiviewToModel({ ...options, views: uploaded });
      }
      if (!id || typeof id !== 'string') throw Error('No task reference');
      remember(id);
    }
    const task = await client.waitForTask(id, {
      signal, timeoutMs: 30 * 60_000,
      onProgress: t => report(t.status === 'queued' ? 'Waiting in Tripo’s queue' :
        'Tripo is building the object' + (typeof t.progress === 'number' ? ' · ' + t.progress + '%' : '')),
    });
    signal.throwIfAborted();
    report('Receiving your object');
    const result = await client.downloadModel(task);
    if (!result?.data.byteLength) throw Error('Empty result');
    return new Blob([result.data], { type: 'model/gltf-binary' });
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof TripoTaskError) {
      remember('');
      throw Error('Tripo could not finish this object. Review the job in Tripo before trying again.');
    }
    if (error instanceof TripoAPIError) throw Error('Tripo declined the request. Check the key, account balance and inputs.');
    throw Error(id ? 'The connection to Tripo stopped. Resume the job to collect the result without submitting again.' :
      'No job reference was received. Check your Tripo jobs before submitting again to avoid a second charge.');
  }
}
