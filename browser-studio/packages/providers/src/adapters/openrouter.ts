/** OpenRouter: images, video, speech and chat. Field names come from openrouter.ai/docs. */
import { PlainError, type ChatMessage, type Choice, type JobHandle, type MediaResult, type ModelSpec, type Provider, type ProviderContext } from '@openhiggsfield/contracts';
import { call, callJson, download, FinalError, fromBase64, poll, toDataUrl } from '../http.ts';

const API = 'https://openrouter.ai/api/v1';
const NAME = 'OpenRouter';
const auth = (c: ProviderContext): Record<string, string> => (c.key ? { authorization: `Bearer ${c.key}` } : {});
const split = (name: string) => { const at = name.indexOf(': '); return at > 0 ? { maker: name.slice(0, at), name: name.slice(at + 2) } : { maker: '', name }; };
const pick = (key: string, values: unknown, numeric = false): Choice | undefined => (Array.isArray(values) && values.length ? { key, values: values.map(String).filter((v) => v !== '-1'), ...(numeric ? { numeric } : {}) } : undefined);

export function readImageModel(m: any): ModelSpec {
  const p = m.supported_parameters ?? {}; const refs = p.input_references;
  const extras = (['quality', 'background', 'output_format'] as const).flatMap((k) => { const c = pick(k, p[k]?.values); return c && c.values.length > 1 ? [{ ...c, label: k === 'output_format' ? 'Format' : k[0]!.toUpperCase() + k.slice(1) }] : []; });
  const aspect = pick('aspect_ratio', p.aspect_ratio?.values); const resolution = pick('resolution', p.resolution?.values);
  return {
    id: m.id, provider: 'openrouter', ...split(m.name), output: 'image', about: m.description ?? '', promptKey: 'prompt', promptRequired: true, extras,
    ...(aspect ? { aspect } : {}), ...(resolution ? { resolution } : {}), ...(p.seed ? { seed: 'seed' } : {}),
    slots: refs?.max > 0 ? { references: { key: 'input_references', accept: 'image', max: refs.max, required: refs.min > 0, list: true } } : {},
  };
}
export function readVideoModel(m: any): ModelSpec {
  const takes = (type: string) => (m.input_modalities ?? []).some((i: any) => i.type === type);
  const must = (type: string) => (m.required_input_modalities ?? []).includes(type);
  const frames: string[] = m.supported_frame_images ?? [];
  const aspect = pick('aspect_ratio', m.supported_aspect_ratios); const resolution = pick('resolution', m.supported_resolutions); const duration = pick('duration', m.supported_durations?.toSorted((a: number, b: number) => a - b), true);
  const slots: ModelSpec['slots'] = {};
  if (frames.includes('first_frame')) slots.start = { key: 'first_frame', accept: 'image', max: 1, required: must('image') && !takes('audio'), list: false };
  if (frames.includes('last_frame')) slots.end = { key: 'last_frame', accept: 'image', max: 1, required: false, list: false };
  if (takes('image')) slots.references = { key: 'input_references', accept: 'image', max: 9, required: must('image') && !slots.start?.required, list: true };
  if (takes('video')) slots.video = { key: 'video', accept: 'video', max: 1, required: must('video'), list: false };
  if (takes('audio')) slots.audio = { key: 'audio', accept: 'audio', max: 1, required: must('audio'), list: false };
  return {
    id: m.id, provider: 'openrouter', ...split(m.name), output: 'video', about: m.description ?? '', promptKey: 'prompt', promptRequired: must('text'), extras: [], slots,
    ...(aspect ? { aspect } : {}), ...(resolution ? { resolution } : {}), ...(duration ? { duration } : {}), ...(m.generate_audio ? { sound: 'generate_audio' } : {}), ...(m.seed ? { seed: 'seed' } : {}),
  };
}
export function readSpeechModel(m: any): ModelSpec {
  const p = m.output_modalities?.[0]?.supported_parameters ?? {}; const voice = pick('voice', p.voice?.values);
  const files: string[] = p.response_format?.values ?? ['mp3'];
  const soundFile = files.includes('mp3') ? undefined : (['wav', 'pcm'] as const).find((file) => files.includes(file));
  return { id: m.id, provider: 'openrouter', ...split(m.name), output: 'audio', about: m.description ?? '', promptKey: 'input', promptRequired: true, extras: [], slots: {}, ...(voice ? { voice } : {}), ...(soundFile ? { soundFile } : {}) };
}

/** Raw samples have no header that says how to play them. These are 16-bit mono: 44.1 kHz from HeyGen, 24 kHz from the others. */
function playable(samples: ArrayBuffer, rate: number): Blob {
  const header = new DataView(new ArrayBuffer(44));
  const tag = (at: number, text: string) => { for (let i = 0; i < text.length; i++) header.setUint8(at + i, text.charCodeAt(i)); };
  tag(0, 'RIFF'); header.setUint32(4, samples.byteLength + 36, true); tag(8, 'WAVEfmt '); header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); header.setUint16(22, 1, true); header.setUint32(24, rate, true); header.setUint32(28, rate * 2, true);
  header.setUint16(32, 2, true); header.setUint16(34, 16, true); tag(36, 'data'); header.setUint32(40, samples.byteLength, true);
  return new Blob([header.buffer, samples], { type: 'audio/wav' });
}

/** Only a few models take sound or video as inline data; the others need a public link, which a page cannot make. */
const INLINE_VIDEO = /^google\/gemini-omni/; const INLINE_AUDIO = /^heygen\//;

function isOpenRouterUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && !parsed.port && !parsed.username && !parsed.password &&
      (parsed.hostname === 'openrouter.ai' || parsed.hostname.endsWith('.openrouter.ai'));
  } catch {
    return false;
  }
}

async function collect(handle: JobHandle, c: ProviderContext): Promise<MediaResult[]> {
  const url = handle.url ?? '';
  if (!isOpenRouterUrl(url)) throw new PlainError('This job cannot be collected any more.');
  const done = await poll(NAME, c, 6, async () => {
    const job = await callJson(NAME, url, c, { headers: auth(c) });
    if (['failed', 'cancelled', 'expired'].includes(job.status)) throw new FinalError(`${NAME}: ${typeof job.error === 'string' ? job.error : job.error?.message ?? 'the model could not make this one'}`);
    c.onStatus?.(job.status === 'in_progress' ? 'Generating' : 'In the queue');
    return job.status === 'completed' ? job : undefined;
  });
  // The signed link needs no key. The other one does, and must stay on their own address.
  if (done.urls?.length) return Promise.all(done.urls.map(async (u: string) => ({ kind: 'video' as const, blob: await download(NAME, u, c) })));
  return Promise.all((done.unsigned_urls ?? []).map(async (u: string) => {
    if (!isOpenRouterUrl(u)) throw new PlainError(`${NAME} sent a link this app will not open.`);
    return { kind: 'video' as const, blob: await download(NAME, u, c, auth(c)) };
  }));
}

export const openrouter: Provider = {
  id: 'openrouter', name: NAME, about: 'Images, video, speech and chat from most big models on one key.', needs: 'key', local: false, inBrowser: true,
  keyPage: 'https://openrouter.ai/settings/keys', makes: ['image', 'video', 'audio', 'text'], chatModel: 'openrouter/auto',
  async models(c) {
    // Public model lists are not an authentication check. A text key can still work
    // if a media catalog is unavailable.
    await callJson(NAME, API + '/key', c, { headers: auth(c) });
    const [images, videos, speech] = await Promise.all(['images/models', 'videos/models', 'audio/speech/models']
      .map(p => callJson(NAME, API + '/' + p, c).catch(() => ({ data: [] }))));
    return [
      ...videos.data.map(readVideoModel),
      ...images.data.filter((m: any) => !m.id.endsWith(':batch')).map(readImageModel),
      ...speech.data.map(readSpeechModel),
    ];
  },
  async generate(r, c) {
    const { model } = r; c.onStatus?.('Sending');
    const picture = async (blob: Blob) => ({ type: 'image_url', image_url: { url: await toDataUrl(blob) } });
    const body: Record<string, unknown> = { model: model.id };
    const put = (choice: Choice | undefined, value?: string) => { if (choice && value && choice.values.includes(value)) body[choice.key] = choice.numeric ? Number(value) : value; };
    if (model.output === 'audio') {
      put(model.voice, r.voice ?? model.voice?.values[0]);
      const response = await call(NAME, `${API}/audio/speech`, c, { headers: auth(c), json: { ...body, input: r.prompt.trim(), response_format: model.soundFile ?? 'mp3' }, paid: true, patient: true });
      const sound = await response.arrayBuffer();
      if (model.soundFile === 'pcm') return [{ kind: 'audio', blob: playable(sound, model.id.startsWith('heygen/') ? 44100 : 24000) }];
      return [{ kind: 'audio', blob: new Blob([sound], { type: model.soundFile ? 'audio/wav' : 'audio/mpeg' }) }];
    }
    if (r.prompt.trim()) body.prompt = r.prompt.trim();
    put(model.aspect, r.aspect); put(model.resolution, r.resolution); put(model.duration, r.duration);
    for (const extra of model.extras) put(extra, r.extras?.[extra.key]);
    if (model.seed && r.seed !== undefined) body.seed = r.seed;
    const references: unknown[] = await Promise.all((r.references ?? []).slice(0, model.slots.references?.max ?? 0).map((m) => picture(m.blob)));
    if (model.output === 'image') {
      if (references.length) body.input_references = references;
      const answer = await callJson(NAME, `${API}/images`, c, { headers: auth(c), json: body, paid: true, patient: true });
      return Promise.all((answer.data ?? []).map(async (d: any) => ({ kind: 'image' as const, blob: d.b64_json ? fromBase64(d.b64_json, d.media_type ?? 'image/png') : await download(NAME, d.url, c) })));
    }
    if (model.sound && r.sound !== undefined) body.generate_audio = r.sound;
    const frames = [];
    if (r.start && model.slots.start) frames.push({ ...(await picture(r.start.blob)), frame_type: 'first_frame' });
    if (r.end && model.slots.end) frames.push({ ...(await picture(r.end.blob)), frame_type: 'last_frame' });
    if (frames.length) body.frame_images = frames;
    if (r.video && model.slots.video) {
      if (!INLINE_VIDEO.test(model.id)) throw new PlainError(`On ${NAME}, ${model.name} only takes a video from a public web address, and this app keeps your files private. Pick Gemini Omni, or use fal or ImagineArt for this.`);
      references.push({ type: 'video_url', video_url: { url: await toDataUrl(r.video.blob) } });
    }
    if (r.audio && model.slots.audio) {
      if (!INLINE_AUDIO.test(model.id)) throw new PlainError(`On ${NAME}, ${model.name} only takes sound from a public web address, and this app keeps your files private. Pick a HeyGen model, or use fal or ImagineArt for this.`);
      references.push({ type: 'audio_url', audio_url: { url: await toDataUrl(r.audio.blob) } });
    }
    if (references.length) body.input_references = references;
    const job = await callJson(NAME, `${API}/videos`, c, { headers: auth(c), json: body, paid: true, patient: true });
    const handle = { url: String(job.polling_url), kind: 'video' };
    c.onAccepted?.(handle);
    return collect(handle, c);
  },
  resume: collect,
  async chat(messages, tools, model, c): Promise<ChatMessage> {
    c.signal?.throwIfAborted();
    if (c.approveTransfer && !c.approveTransfer(model, [
      'Chat history: '+messages.length+' messages, '+tools.length+' available tools.',
      messages.findLast(m=>m.role==='user')?.content || '',
    ].join('\n'))) throw new PlainError('Cancelled. No messages sent.');
    c.signal?.throwIfAborted();
    const answer = await callJson(NAME, `${API}/chat/completions`, c, { headers: auth(c), json: { model, messages, ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: t })) } : {}) }, paid: true });
    const message = answer.choices?.[0]?.message;
    if (!message) throw new PlainError(`${NAME} sent an empty answer.`);
    return { role: 'assistant', content: message.content ?? '', ...(message.tool_calls?.length ? { tool_calls: message.tool_calls } : {}) };
  },
};
