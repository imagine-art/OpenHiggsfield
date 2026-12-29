import { PlainError, type ProviderContext } from '@openhiggsfield/contracts';

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason);
  const stop = () => { clearTimeout(timer); reject(signal!.reason); };
  const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
  signal?.addEventListener('abort', stop, { once: true });
});

/** Pulls the readable part out of the many shapes services use for errors. */
export function reason(body: unknown, status: number): string {
  const b = body as Record<string, any> | null;
  const first = Array.isArray(b?.detail) ? b.detail[0]?.msg : b?.detail;
  const text = b?.error?.message ?? b?.message ?? (typeof first === 'string' ? first : first?.message) ?? (typeof b?.error === 'string' ? b.error : undefined);
  if (typeof text === 'string' && text.trim()) return text.trim().slice(0, 300);
  if (status === 401 || status === 403) return 'the key was not accepted';
  if (status === 402) return 'there is not enough credit on that account';
  if (status === 429) return 'too many requests, try again in a minute';
  return `it answered with code ${status}`;
}

export interface Call { method?: string; headers?: Record<string, string>; json?: unknown; body?: BodyInit; /** The request may cost money, so an unclear answer says so. */ paid?: boolean }

export async function call(service: string, url: string, context: ProviderContext, options: Call = {}): Promise<Response> {
  const run = context.fetch ?? fetch;
  let response: Response;
  try {
    response = await run(url, {
      method: options.method ?? (options.json !== undefined || options.body ? 'POST' : 'GET'),
      headers: { ...(options.json !== undefined ? { 'content-type': 'application/json' } : {}), ...options.headers },
      ...(options.json !== undefined ? { body: JSON.stringify(options.json) } : options.body ? { body: options.body } : {}),
      ...(context.signal ? { signal: context.signal } : {}),
    });
  } catch (error) {
    if (context.signal?.aborted) throw error;
    throw new PlainError(`Could not reach ${service}.${options.paid ? ' It may still have started the job, so check your history there before you try again.' : ''}`, options.paid);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (url.startsWith('/api/imagineart/') && response.status === 429) {
      throw new FinalError(reason(body, response.status));
    }
    const unclear = Boolean(options.paid && response.status >= 500);
    throw new PlainError(`${service}: ${reason(body, response.status)}.${!url.startsWith('/api/imagineart/') && (response.status === 401 || response.status === 403) ? ' Check your key under Sources.' : ''}${unclear ? ' It may still have started the job, so check your history there before you try again.' : ''}`.replace('..', '.'), unclear);
  }
  return response;
}

export const callJson = async (service: string, url: string, context: ProviderContext, options: Call = {}): Promise<any> => {
  const response = await call(service, url, context, options);
  try { return await response.json(); } catch { throw new PlainError(`${service} sent an answer this app could not read.`, options.paid); }
};

/** Asks again until `check` returns something. Short network trouble does not end a job that is already paid for. */
export async function poll<T>(service: string, context: ProviderContext, seconds: number, check: () => Promise<T | undefined>, minutes = 30): Promise<T> {
  const pause = context.pause ?? seconds * 1000;
  const until = Date.now() + minutes * 60_000;
  let trouble = 0;
  while (Date.now() < until) {
    try {
      const done = await check();
      if (done !== undefined) return done;
      trouble = 0;
    } catch (error) {
      if (context.signal?.aborted || (error instanceof PlainError && error.name === 'FinalError') || ++trouble > 5) throw error;
    }
    await wait(pause, context.signal);
  }
  throw new PlainError(`${service} is still working after ${minutes} minutes. Open the library later to collect the result.`);
}
/** The service said the job is over and there is nothing to collect. */
export class FinalError extends PlainError { constructor(message: string) { super(message); this.name = 'FinalError'; } }

export async function download(service: string, url: string, context: ProviderContext, headers: Record<string, string> = {}): Promise<Blob> {
  if (!/^(https:\/\/|data:|http:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/])/.test(url)) throw new PlainError(`${service} sent a link this app will not open.`);
  const response = await call(service, url, context, { headers });
  const blob = await response.blob().catch((error: unknown) => {
    if (context.signal?.aborted) throw error;
    throw new PlainError(`The connection to ${service} dropped while the result was downloading. Check again to collect it.`);
  });
  if (!blob.size) throw new PlainError(`${service} sent an empty file.`);
  return blob;
}

export async function toDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}
export const fromBase64 = (data: string, type: string) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type });
