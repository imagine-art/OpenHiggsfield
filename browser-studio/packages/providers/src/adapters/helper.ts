/** The local helper that comes with this app (apps/runner): speech with this computer's own voices, and Replicate, which pages cannot call directly. */
import { PlainError, type JobHandle, type MediaKind, type MediaResult, type ModelSpec, type Provider, type ProviderContext } from '@openhiggsfield/contracts';
import { call, callJson, download, FinalError, NotFoundError, poll, toDataUrl } from '../http.ts';
import { inputFor, specFrom } from '../spec.ts';
import { findFiles, readFields } from './fal.ts';

const base = (c: ProviderContext) => (c.url || 'http://127.0.0.1:4747').replace(/\/+$/, '');
export const computerVoice: Provider = {
  id: 'computer-voice', name: 'This computer', about: 'The voices already on your computer. Free and private.', needs: 'runner', local: true, inBrowser: false, defaultUrl: 'http://127.0.0.1:4747', makes: ['audio'],
  async models(c) {
    const { voices } = await callJson('The local helper', `${base(c)}/api/voices`, c);
    if (!voices.length) throw new PlainError('This computer has no voices the helper can use.');
    return [{ id: 'say', provider: 'computer-voice', name: 'Computer voice', maker: 'Your computer', output: 'audio', about: 'Reads text with a voice that is already installed.', promptKey: 'text', promptRequired: true, promptMax: 5000, extras: [], slots: {}, voice: { key: 'voice', values: voices.map((v: any) => v.id), labels: Object.fromEntries(voices.map((v: any) => [v.id, `${v.id} (${v.language})`])) } }];
  },
  async generate({ prompt, voice }, c) { c.onStatus?.('Speaking'); const r = await call('The local helper', `${base(c)}/api/speak`, c, { json: { text: prompt.trim(), voice: voice ?? '' } }); return [{ kind: 'audio', blob: await r.blob() }]; },
};

const NAME = 'Replicate';
const fieldsOf = (m: any) => { const schemas = m.latest_version?.openapi_schema?.components?.schemas ?? {}; return readFields(schemas.Input ?? {}, schemas); };
const auth = (c: ProviderContext): Record<string, string> => (c.key ? { authorization: `Bearer ${c.key}` } : {});
const PICKS: Record<string, MediaKind> = { 'text-to-image': 'image', 'image-editing': 'image', 'text-to-video': 'video', 'image-to-video': 'video', 'text-to-speech': 'audio' };
async function collect(h: JobHandle, c: ProviderContext): Promise<MediaResult[]> {
  const id = encodeURIComponent(h.id ?? ''); const kind = (h.kind ?? 'image') as MediaKind;
  const done = await poll(NAME, c, 3, async () => { const now = await callJson(NAME, `${base(c)}/api/replicate/predictions/${id}`, c, { headers: auth(c) }); if (now.status === 'failed' || now.status === 'canceled') throw new FinalError(`${NAME}: ${now.error ?? 'the model could not make this one'}`); c.onStatus?.(now.status === 'processing' ? 'Generating' : 'In the queue'); return now.status === 'succeeded' ? now : undefined; });
  const urls = [done.output].flat(3).filter((u) => typeof u === 'string' && u.startsWith('https://')) as string[]; const found = urls.length ? urls : findFiles(done.output, kind);
  if (!found.length) throw new PlainError(`${NAME} finished but sent no ${kind}.`);
  return Promise.all(found.map(async (u) => ({ kind, blob: await download(NAME, `${base(c)}/api/replicate/file?url=${encodeURIComponent(u)}`, c) })));
}
/** Only official models have their own address for new jobs. Every other model answers 404 there and runs by version. */
async function submit(model: string, input: Record<string, unknown>, c: ProviderContext) {
  const api = `${base(c)}/api/replicate`; const headers = auth(c);
  try { return await callJson(NAME, `${api}/models/${model}/predictions`, c, { headers, json: { input }, paid: true, patient: true }); }
  catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    const version = (await callJson(NAME, `${api}/models/${model}`, c, { headers })).latest_version?.id;
    if (!version) throw error;
    return callJson(NAME, `${api}/predictions`, c, { headers, json: { version, input }, paid: true, patient: true });
  }
}
export const replicate: Provider = {
  id: 'replicate', name: NAME, about: 'Thousands of community models. Its server refuses calls from web pages, so it needs the local helper.', needs: 'key', local: false, inBrowser: false, defaultUrl: 'http://127.0.0.1:4747', keyPage: 'https://replicate.com/account/api-tokens', makes: ['image', 'video', 'audio'],
  async models(c) {
    if (!c.key) throw new PlainError(`Add your ${NAME} key first.`);
    const lists = await Promise.all(Object.entries(PICKS).map(async ([slug, output]) => ((await callJson(NAME, `${base(c)}/api/replicate/collections/${slug}`, c, { headers: auth(c) }).catch(() => ({ models: [] }))).models as any[]).map((m): ModelSpec => ({ ...specFrom({ id: `${m.owner}/${m.name}`, provider: 'replicate', name: m.name, maker: m.owner, output, about: m.description ?? '' }, fieldsOf(m)), ...(m.latest_version ? {} : { partial: true }) }))));
    const all = lists.flat();
    if (!all.length) throw new PlainError('No Replicate models found. Start the local helper and check your token.');
    return all.filter((m, i) => all.findIndex((x) => x.id === m.id) === i);
  },
  async describe(model, c) { const m = await callJson(NAME, `${base(c)}/api/replicate/models/${model.id}`, c, { headers: auth(c) }); return specFrom(model, fieldsOf(m)); },
  async generate(request, c) {
    const input = await inputFor(request, (m) => toDataUrl(m.blob)); c.onStatus?.('Sending');
    const job = await submit(request.model.id, input, c);
    const handle = { id: String(job.id), kind: request.model.output }; c.onAccepted?.(handle); return collect(handle, c);
  },
  resume: collect,
};
