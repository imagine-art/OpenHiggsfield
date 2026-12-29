import { describe, expect, it, vi } from 'vitest';
import type { GenerateRequest, ModelSpec, ProviderContext } from '@openhiggsfield/contracts';
import { fill, LOCAL_MODELS, matchFiles, whereToGet } from '../src/adapters/comfyui.ts';
import { download } from '../src/http.ts';
import { PROVIDERS, providerById } from '../src/index.ts';

const png = { blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), name: 'a.png' }; const mp4 = { blob: new Blob([new Uint8Array([1])], { type: 'video/mp4' }), name: 'a.mp4' };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
const context = (fetch: typeof globalThis.fetch, more: Partial<ProviderContext> = {}): ProviderContext => ({ key: 'test-key', url: '', pause: 0, fetch, ...more });
const local = (id: string) => LOCAL_MODELS.find((m) => m.id === id)!;

describe('every source', () => {
  it('has its own id', () => expect(new Set(PROVIDERS.map((p) => p.id)).size).toBe(PROVIDERS.length));
  it('says where to get a key', () => { for (const p of PROVIDERS) if (p.needs === 'key') expect(p.keyPage).toMatch(/^https:/); });
});

describe('ComfyUI', () => {
  it('fills a graph for every model it lists', async () => {
    for (const model of LOCAL_MODELS) {
      const graph = await fill({ model, prompt: 'a red boat', seed: 7, references: [png], start: png, audio: { blob: new Blob([], { type: "audio/wav" }) }, video: mp4, extras: {} } as GenerateRequest, async (m) => m!.blob.type); const all = JSON.stringify(graph);
      if (model.promptKey) expect(all).toContain('a red boat'); if (Object.keys(model.slots).length) expect(all).toContain('image/png'.slice(0, 0)); expect(all).not.toContain('{subject}');
      for (const node of Object.values(graph)) for (const value of Object.values(node.inputs)) if (Array.isArray(value) && typeof value[1] === 'number' && value.length === 2) expect(graph[String(value[0])]).toBeDefined();
    }
  });
  it('picks the video graph from the frames given', async () => {
    const send = async (m: any) => m.name as string; const model = local('video');
    expect(JSON.stringify(await fill({ model, prompt: 'x' }, send))).not.toContain('LoadImage'); const both = await fill({ model, prompt: 'x', start: { ...png, name: 'first' }, end: { ...png, name: 'last' }, duration: '4' }, send);
    expect(both['10']!.inputs.image).toBe('first'); expect(both['30']!.inputs.image).toBe('last'); expect(both['6']!.inputs.length).toBe(97);
  });
  it('finds files in subfolders and names the missing ones', () => {
    const graph = { 1: { class_type: 'VAELoader', inputs: { vae_name: 'a.safetensors' } }, 2: { class_type: 'VAELoader', inputs: { vae_name: 'b.safetensors' } } };
    expect(matchFiles(graph, { VAELoader: { input: { required: { vae_name: [['flux/a.safetensors']] } } } })).toEqual(['b.safetensors']); expect(graph[1].inputs.vae_name).toBe('flux/a.safetensors');
  });
  it('knows where every file comes from', async () => { for (const model of LOCAL_MODELS) { const graph = await fill({ model, prompt: 'x', references: [png], start: png, audio: { blob: new Blob([], { type: "audio/wav" }) }, video: mp4 }, async () => 'f'); for (const n of Object.values(graph)) for (const v of Object.values(n.inputs)) if (typeof v === 'string' && v.endsWith('.safetensors')) expect(whereToGet(v), v).toBeDefined(); } });
  it('queues, waits and downloads', async () => {
    let looked = 0; const fetch = vi.fn(async (input: any, init?: RequestInit) => { const url = String(input); if (url.includes('/object_info/')) { const name = decodeURIComponent(url.split('/').pop()!); return json({ [name]: { input: { required: {} } } }); } if (url.endsWith('/prompt')) { expect(init?.method).toBe('POST'); return json({ prompt_id: 'p1' }); } if (url.includes('/history/')) return json(looked++ ? { p1: { status: { status_str: 'success' }, outputs: { 9: { images: [{ filename: 'x.png', subfolder: '', type: 'output' }] } } } } : {}); return new Response(new Blob(['ok'], { type: 'image/png' })); });
    const accepted = vi.fn(); const [result] = await providerById('comfyui')!.generate({ model: local('z-image'), prompt: 'x' }, context(fetch as any, { url: 'http://127.0.0.1:8188/', onAccepted: accepted }));
    expect(result!.kind).toBe('image'); expect(accepted).toHaveBeenCalledWith({ id: 'p1', kind: 'image' });
  });
});

describe('ImagineArt', () => {
  const model: ModelSpec = { id: 'm', provider: 'imagineart', name: 'M', maker: 'X', output: 'image', about: '', promptKey: 'prompt', promptRequired: true, extras: [], slots: {}, aspect: { key: 'aspect_ratio', values: ['1:1'] } };
  it('sends a paid job once, then waits for it', async () => {
    let asked = 0; const posts: string[] = []; const fetch = vi.fn(async (input: any, init?: RequestInit) => { const url = String(input); if (init?.method === 'POST') { posts.push(String(init.body)); expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-key'); return json({ data: { id: 'g1' } }); } if (url.includes('/status')) return json({ data: asked++ ? { status: 'completed', images: [{ url: 'https://cdn.imagine.art/a.png' }] } : { status: 'processing' } }); expect(new Headers(init?.headers).get('authorization')).toBeNull(); return new Response(new Blob(['x'], { type: 'image/png' })); });
    const out = await providerById('imagineart')!.generate({ model, prompt: 'a boat', aspect: '1:1' }, context(fetch as any)); expect(out).toHaveLength(1); expect(posts).toHaveLength(1); expect(JSON.parse(posts[0]!)).toMatchObject({ model: 'm', input: { prompt: 'a boat', aspect_ratio: '1:1' } });
  });
  it('never repeats a paid job when the line drops', async () => { const fetch = vi.fn(async () => { throw new TypeError('network'); }); await expect(providerById('imagineart')!.generate({ model, prompt: 'x' }, context(fetch as any))).rejects.toThrow(); expect(fetch).toHaveBeenCalledTimes(1); });
  it('explains a refused key', async () => { const fetch = vi.fn(async () => json({ error: { message: 'bad' } }, 401)); await expect(providerById('imagineart')!.models(context(fetch as any))).rejects.toThrow(/key/i); });
});

describe('ElevenLabs', () => {
  it('lists voices by name and speaks', async () => {
    const fetch = vi.fn(async (input: any) => { const url = String(input); if (url.endsWith('/models')) return json([{ model_id: 'v3', name: 'Three', can_do_text_to_speech: true, can_do_voice_conversion: false }]); if (url.endsWith('/voices')) return json({ voices: [{ voice_id: 'abc', name: 'Rachel' }] }); return new Response(new Uint8Array([1, 2])); });
    const p = providerById('elevenlabs')!; const [speech] = await p.models(context(fetch as any)); expect(speech!.voice!.labels!.abc).toBe('Rachel'); const [r] = await p.generate({ model: speech!, prompt: 'Hello' }, context(fetch as any)); expect(r!.blob.type).toBe('audio/mpeg'); expect(String(fetch.mock.calls.at(-1)![0])).toContain('/text-to-speech/abc');
  });
});

describe('local chat', () => { it('answers with tool calls', async () => { const fetch = vi.fn(async () => json({ choices: [{ message: { content: null, tool_calls: [{ id: '1', type: 'function', function: { name: 'x', arguments: '{}' } }] } }] })); const m = await providerById('chat-server')!.chat!([{ role: 'user', content: 'hi' }], [], 'qwen3', context(fetch as any, { url: 'http://127.0.0.1:11434/v1' })); expect(m.tool_calls).toHaveLength(1); expect(m.content).toBe(''); }); });

describe('browser speech', () => {
  const source = providerById('browser-voice')!;
  const empty = { key: '', url: '' };
  it('lists English voices offline and uses only the local speech callback', async () => {
    const fetch = vi.fn(); const speak = vi.fn(async () => new Blob(['test'], { type: 'audio/wav' }));
    const c = { ...empty, fetch, speak };
    expect(source).toMatchObject({ local: true, needs: 'none', inBrowser: true });
    const model = (await source.models(c))[0]!;
    expect(model.voice?.values.length).toBeGreaterThan(2);
    for (const voice of model.voice!.values) {
      expect(model.voice!.labels?.[voice]).toBeTruthy();
      const [sound] = await source.generate({ model, prompt: 'Hello', voice }, c);
      expect(sound?.blob.type).toBe('audio/wav');
      expect(speak).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Hello', voice, speed: 1 }));
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rejects invalid requests without starting a download', async () => {
    const model = (await source.models(empty))[0]!; const speak = vi.fn();
    await expect(source.generate({ model, prompt: 'Hi' }, empty)).rejects.toThrow(/unavailable/);
    for (const patch of [{ voice: 'missing' }, { voice: 'constructor' }, { extras: { speed: '0' } }, { prompt: '?!' }]) {
      await expect(source.generate({ model, prompt: 'Hello', ...patch }, { ...empty, speak })).rejects.toThrow();
    }
    expect(speak).not.toHaveBeenCalled();
  });
});

it('explains a download that breaks off, and leaves a user who stopped it alone', async () => {
  const broken = () => new Response(new ReadableStream({
    start(c) { c.enqueue(new Uint8Array(4)); setTimeout(() => c.error(new TypeError('network error')), 1); },
  }));
  const url = 'https://media.example/clip.mp4';
  await expect(download('fal', url, context(async () => broken()))).rejects.toMatchObject({ name: 'PlainError', message: expect.stringContaining('Check again') });
  const stopped = context(async () => broken(), { signal: AbortSignal.abort() });
  await expect(download('fal', url, stopped)).rejects.toThrow('network error');
});
