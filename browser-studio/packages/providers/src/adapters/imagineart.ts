import { PlainError, type JobHandle, type MediaInput, type MediaKind, type ModelSpec, type Provider, type ProviderContext } from '@openhiggsfield/contracts';
import { callJson, call, download, FinalError, poll } from '../http.ts';
import { inputFor, specFrom, type Field } from '../spec.ts';

const API = 'https://api.imagine.art/v1';
const NAME = 'ImagineArt';
const KINDS: Record<string, Field['kind']> = { string: 'text', enum: 'enum', int: 'int', bool: 'bool', url: 'url', url_list: 'urls' };
interface RawInput {
  name: string; kind: string; required: boolean; values: string[] | null;
  min: number | null; max: number | null; max_items: number | null; max_length: number | null;
}
interface RawModel {
  id: string; type: string; name?: string; maker?: string; description?: string;
  inputs: RawInput[]; deprecated_at?: string | null; replaced_by?: string | null;
}
export function imagineModels(models: RawModel[]): ModelSpec[] {
  return models.filter(m => !m.deprecated_at && ['image','video'].includes(m.type)).map(m => {
    const fields = m.inputs.map(i => ({
      name: i.name, kind: KINDS[i.kind] ?? 'text', required: i.required,
      values: i.values ?? undefined, min: i.min ?? undefined, max: i.max ?? undefined,
      maxItems: i.max_items ?? undefined, maxLength: i.max_length ?? undefined,
    }));
    const spec = specFrom({id:m.id, provider:'imagineart', name:m.name || m.id, maker:m.maker || NAME,
      output:m.type as MediaKind, about:m.description || (m.name || m.id) + ' by ' + (m.maker || NAME)}, fields);
    if (m.inputs.some(i => i.kind === 'draft' && i.name === 'draft_id')) spec.draftKey = 'draft_id';
    return spec;
  });
}

// The page uses only its own loopback runner. A server embedding this package
// can also supply its own authenticated transport. No browser takes a key.
const server = (c: ProviderContext) => typeof window === 'undefined' && !!c.fetch && !!c.key;
const auth = (c: ProviderContext) => ({ authorization:'Bearer ' + c.key });
function route(action: string) {
  if (typeof location === 'undefined' || location.protocol !== 'http:' ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname))
    throw new PlainError('Open the local app to use your ImagineArt key.');
  return '/api/imagineart/' + action;
}

export async function connectImagine(c: ProviderContext) {
  const result = await callJson(NAME, route('connect'), c, {json:{}});
  if (!result?.ready) throw new PlainError('Restart the app with your ImagineArt key, then reconnect.');
}

async function upload({blob}: MediaInput, c: ProviderContext): Promise<string> {
  c.onStatus?.('Uploading your file');
  if (!blob.size || blob.size > 100 * 1024 * 1024) throw new PlainError('Choose a nonempty file up to 100 MB.');
  const type = blob.type.split(';')[0]!;
  const file = await callJson(NAME, route('upload'), c, {method:'POST', headers:{'content-type':type}, body:blob});
  if (!file?.url) throw new PlainError('The file could not be uploaded. Try again.');
  return file.url;
}

async function collect(handle: JobHandle, c: ProviderContext) {
  const id = handle.id;
  if (!id) throw new PlainError('The job number is missing. Check your ImagineArt history.');
  const direct = server(c);
  const done = await poll(NAME, c, handle.kind === 'image' ? 3 : 5, async () => {
    const data = direct
      ? (await callJson(NAME, API + '/generations/' + encodeURIComponent(id) + '/status', c, {headers:auth(c)})).data
      : await callJson(NAME, route('status'), c, {json:{id}});
    if (data.status === 'failed') throw new FinalError('ImagineArt could not finish this generation. Your credits were refunded.');
    if (data.status === 'completed') return data;
    c.onStatus?.(data.status === 'processing' ? 'Generating' : 'In the queue');
    return undefined;
  }, 10);
  c.onStatus?.('Saving to your library');
  const files: {url:string}[] = [...(done.images ?? []), ...(done.videos ?? [])];
  return Promise.all(files.map(async (file, index) => {
    const kind: MediaKind = index < (done.images?.length ?? 0) ? 'image' : 'video';
    const blob = direct ? await download(NAME, file.url, c) :
      await (await call(NAME, route('result'), c, {json:{id,index}})).blob();
    if (!blob.size) throw new PlainError('The download was empty. Collect it again from Library.');
    return { kind, blob };
  }));
}

export const imagineart: Provider = {
  id:'imagineart', name:NAME, about:'Make or edit pictures, animate portraits, generate clips and enlarge media.',
  needs:'runner', local:false, inBrowser:false, keyPage:'https://platform.imagine.art/', makes:['image','video'],
  async models(c) {
    const models: RawModel[] = [];
    const seen = new Set<string>();
    let cursor = '';
    do {
      const url = API + '/models?limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
      const page = await callJson(NAME, url, c, server(c) ? {headers:auth(c)} : {});
      models.push(...page.data);
      cursor = page.pagination?.next_cursor ?? '';
      if ((page.pagination?.has_more && !cursor) || seen.has(cursor)) throw new PlainError('ImagineArt sent an incomplete list. Refresh the models.');
      seen.add(cursor);
    } while (cursor);
    return imagineModels(models);
  },
  async generate(request, c) {
    const { model } = request;
    const input = await inputFor(request, m => upload(m, c));
    if (model.draftKey) {
      const draft = request.extras?.[model.draftKey]?.trim();
      if (!draft) throw new PlainError('Choose a completed draft first.');
      input[model.draftKey] = draft;
    }
    c.signal?.throwIfAborted();
    c.onStatus?.('Sending');
    const json = { model:model.id, input };
    const job = server(c)
      ? (await callJson(NAME, API + '/' + model.output + '/generate', c, {headers:auth(c), json, paid:true})).data
      : await callJson(NAME, route(model.output), c, {json, paid:true});
    if (!job?.id) throw new PlainError('No job number returned. Check your history before trying again.', true);
    const handle = { id:String(job.id), kind:model.output };
    c.onAccepted?.(handle);
    return collect(handle, c);
  },
  resume:collect,
};
