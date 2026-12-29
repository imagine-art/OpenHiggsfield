/** Local adapter for @imagineartofficial/sdk. Only the runner holds the key and signed result links. */
import type { Imagine, ImagineError, MediaOutput } from '@imagineartofficial/sdk';
import { setTimeout as pause } from 'node:timers/promises';

const api = 'https://api.imagine.art/v1';
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const modelId = /^[a-z\d][a-z\d._-]{0,199}$/i;
const refunded = 'ImagineArt could not finish this generation. Your credits were refunded.';
const fail = (status: number, message: string, seconds?: number) =>
  Response.json({ message }, { status, headers: seconds === undefined ? {} : { 'retry-after': String(seconds) } });
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

async function replacement(client: Imagine, model: string, signal: AbortSignal) {
  let cursor: string | undefined;
  const seen = new Set<string>();
  do {
    const page = await client.models.list({ limit: 100, cursor }, { signal });
    const item = page.data.find(entry => entry.id === model);
    if (item) return typeof item.replaced_by === 'string' && modelId.test(item.replaced_by) ? item.replaced_by : undefined;
    cursor = page.pagination?.next_cursor ?? undefined;
    if (!cursor || seen.has(cursor)) return;
    seen.add(cursor);
  } while (!signal.aborted);
}

// Never forward error text, request headers, or a provider response body to the page.
async function rejected(error: ImagineError, client: Imagine, model: string | undefined, signal: AbortSignal, retryMs?: number) {
  switch (error.status) {
    case 400: return fail(400, 'ImagineArt could not use these settings or files. Check them and try again.');
    case 401: return fail(401, 'ImagineArt declined the key. Restart the local app with a valid key.');
    case 402:
      if (error.code === 1210) return fail(402, 'Your organization’s ImagineArt spending limit was reached. Ask its owner to raise the limit.');
      if (error.code === 1101) return fail(402, 'Your ImagineArt balance is too low. Add credits before trying again.');
      return fail(402, 'Check your ImagineArt balance and spending limits before trying again.');
    case 403: return fail(403, 'Your organization blocked this request. Ask its owner to check allowed networks, sites and models.');
    case 404: return fail(404, 'ImagineArt could not find that job or file. Check that you used the same organization.');
    case 410: {
      const next = model && await replacement(client, model, signal).catch(() => undefined);
      return fail(410, 'ImagineArt retired this model. ' + (next ? 'Choose ' + next + ' instead.' : 'Choose another model.'));
    }
    case 422: return fail(422, 'ImagineArt declined this prompt, file or combination of settings. Change them and try again. No credits were charged.');
    case 429: {
      const seconds = retryMs !== undefined && Number.isFinite(retryMs) ? Math.ceil(retryMs / 1000) : undefined;
      return fail(429, 'Too many ImagineArt requests. ' + (seconds ? 'Wait ' + seconds + ' seconds before trying again.' : 'Wait for another request to finish.'), seconds);
    }
    case 500: return fail(500, 'ImagineArt had a server problem. Please try again in a moment.');
    default: return fail(502, model ? 'ImagineArt did not confirm the request. Check your history before sending it again.' :
      'Could not reach ImagineArt. Check your connection and try again.');
  }
}

async function upload(client: Imagine, bytes: Buffer, contentType: string, signal: AbortSignal) {
  if (!bytes.length || !/^(image|video|audio)\/[a-z\d.+-]+$/i.test(contentType) || contentType === 'image/svg+xml')
    return fail(415, 'Choose a picture, video or audio file up to 100 MB.');
  const file = await client.files.upload(bytes, { contentType, wait: false, signal });
  if (typeof file.id !== 'string' || !uuid.test(file.id)) return fail(502, 'ImagineArt did not confirm the upload. Choose the file again.');
  // SDK 0.1.0 may finish waiting at "processing". The API requires "finished".
  const check = AbortSignal.any([signal, AbortSignal.timeout(60_000)]);
  try {
    while (!check.aborted) {
      await pause(2_000, undefined, { signal: check });
      const current = await client.files.status(file.id, { signal: check }).catch(error => {
        if (error?.status !== 500) throw error; // Also means still processing during upload.
      });
      if (current?.status === 'finished' && current.id === file.id) return Response.json({ url: file.url });
      if (current?.status === 'error') return fail(422, 'ImagineArt could not read that file. Choose another file.');
    }
  } catch (error) {
    if (!check.aborted) throw error;
  }
  signal.throwIfAborted();
  return fail(504, 'ImagineArt could not prepare the file within a minute. Try a smaller file.');
}

// Only download outputs supplied by the authenticated status call. Check each redirect
// against the studio's media hosts as well. The SDK key is never sent to storage.
async function download(file: MediaOutput | undefined, get: typeof fetch, stop: AbortSignal) {
  if (!file) return fail(404, 'This generation has no such file.');
  const signal = AbortSignal.any([stop, AbortSignal.timeout(120_000)]);
  let url = new URL(file.url);
  for (let hop = 0; hop < 5; hop++) {
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !/(^|\.)(imagine\.art|amazonaws\.com|storage\.googleapis\.com|r2\.cloudflarestorage\.com|cloudfront\.net)$/.test(url.hostname)) break;
    const result = await get(url, { signal, redirect: 'manual', credentials: 'omit' });
    const type = result.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
    if (result.status === 200 && result.body && /^(image\/(png|jpeg|webp|avif|gif|heic)|video\/[a-z\d.+-]+|application\/octet-stream)$/.test(type))
      return result;
    await result.body?.cancel();
    const next = result.headers.get('location');
    if (!next || result.status < 300 || result.status >= 400) break;
    url = new URL(next, url);
  }
  return fail(502, 'The result file could not be downloaded. Reopen this generation in your library.');
}

export function createImagineArt(get: typeof fetch) {
  const apiKey = process.env.IMAGINE_API_KEY?.trim();
  // Other local tools start child processes. Keep this key out of their environment.
  delete process.env.IMAGINE_API_KEY;
  const results = new Map<string, { expires: number; files: MediaOutput[] }>();
  return async (action: string, data: Buffer, type: string, signal: AbortSignal): Promise<Response> => {
    if (!apiKey) return fail(401, 'Open the app and add your ImagineArt key in the local launcher.');
    const sdk = await import('@imagineartofficial/sdk');
    const client = new sdk.Imagine({ apiKey, baseURL: api, maxRetries: 0 });
    let model: string | undefined;
    try {
      signal.throwIfAborted();
      if (action === 'upload') return await upload(client, data, type, signal);
      let body: unknown;
      try { body = JSON.parse(data.toString('utf8')); } catch { return fail(400, 'Send a valid ImagineArt request.'); }
      if (!record(body)) return fail(400, 'Send a valid ImagineArt request.');
      const keys = Object.keys(body).sort().join(',');
      if (action === 'connect' && keys === '') {
        const page = await client.models.list({ limit: 1 }, { signal });
        if (!Array.isArray(page.data)) return fail(502, 'ImagineArt could not confirm your key. Try again.');
        return Response.json({ ready: true });
      }
      if ((action === 'image' || action === 'video') && keys === 'input,model' &&
          typeof body.model === 'string' && modelId.test(body.model) && record(body.input)) {
        model = body.model;
        const job = await client[action].generate({ model, input: body.input }, { wait: false, signal });
        if (typeof job.id !== 'string' || !uuid.test(job.id)) return fail(502, 'ImagineArt did not return a job number. Check your history before sending again.');
        return Response.json({ id: job.id });
      }
      const { id, index } = body;
      if (typeof id !== 'string' || !uuid.test(id)) return fail(400, 'Check the ImagineArt job number.');
      const result = action === 'result' && keys === 'id,index' && typeof index === 'number' && Number.isSafeInteger(index) && index >= 0;
      if (result) {
        const saved = results.get(id);
        if (saved && saved.expires > Date.now()) return await download(saved.files[index], get, signal);
      } else if (action !== 'status' || keys !== 'id') return fail(400, 'Check the ImagineArt request.');
      // A resumed download may need a fresh signed URL after the runner restarts.
      const job = await client.generations.get(id, { signal });
      if (job.id !== id) return fail(502, 'ImagineArt could not confirm that job. Check again in the library.');
      if (job.status === 'failed') return result ? fail(422, refunded) : Response.json({ status: 'failed', message: refunded });
      if (job.status === 'processing' || job.status === 'pending')
        return result ? fail(409, 'Wait for the generation to finish.') : Response.json({ status: job.status });
      if (job.status !== 'completed') return fail(502, 'ImagineArt could not confirm the job status. Try again.');
      const images = job.images ?? [], videos = job.videos ?? [];
      const files = [...images, ...videos];
      if (!files.length || !files.every(file => typeof file?.url === 'string'))
        return fail(502, 'The generation finished but ImagineArt returned no files. Check the library again.');
      results.delete(id);
      if (results.size >= 128) results.delete(results.keys().next().value!);
      results.set(id, { expires: Date.now() + 5 * 60_000, files });
      if (result) return await download(files[index], get, signal);
      return Response.json({ status: 'completed',
        ...(images.length ? { images: images.map((_, i) => ({ url: 'output:' + i })) } : {}),
        ...(videos.length ? { videos: videos.map((_, i) => ({ url: 'output:' + (images.length + i) })) } : {}),
      });
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof sdk.ImagineError) return rejected(error, client, model, signal,
        error instanceof sdk.RateLimitError ? error.retryAfterMs : undefined);
      return fail(502, model ? 'Check your ImagineArt history before sending again.' : 'ImagineArt could not complete this request. Try again.');
    }
  };
}
