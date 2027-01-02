import { describe, expect, it, vi } from 'vitest';
import type { MediaKind, ModelSpec, ProviderContext } from '@openhiggsfield/contracts';
import { mediaConflict, missing, providerById } from '../src/index.ts';

const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const link = { type: 'string', format: 'uri', nullable: true };
const links = { type: 'array', items: { type: 'string', format: 'uri' } };
const replicate = providerById('replicate')!;

/** Describes a model from the field names it publishes, then returns the input that a job would send. */
async function open(output: MediaKind, properties: Record<string, unknown>, required: string[] = []) {
  const sent: Record<string, unknown>[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { sent.push(JSON.parse(String(init.body)).input); return json({ id: 'p1' }); }
    if (url.includes('/predictions/')) return json({ status: 'succeeded', output: ['https://replicate.delivery/result'] });
    if (url.includes('/file?')) return new Response('result');
    return json({ latest_version: { id: 'v1', openapi_schema: { components: { schemas: { Input: { required, properties: { prompt: { type: 'string' }, ...properties } } } } } } });
  });
  const context = { key: 'test-key', url: '', pause: 0, fetch } as unknown as ProviderContext;
  const base: ModelSpec = { id: 'a/b', provider: 'replicate', name: 'b', maker: 'a', output, about: '', promptRequired: false, extras: [], slots: {} };
  const model = await replicate.describe!(base, context);
  return { model, sent, run: (files: object) => replicate.generate({ model, prompt: 'at night', ...files }, context) };
}
const file = (text: string, type = 'image/png') => ({ blob: new Blob([text], { type }) });
const data = (text: string, type = 'image/png') => `data:${type};base64,${btoa(text)}`;

describe('Replicate file inputs', () => {
  it.each([
    ['google/nano-banana and bytedance/seedream-4', 'image_input'],
    ['black-forest-labs/flux-2-pro', 'input_images'],
    ['qwen/qwen-image-edit-plus', 'image'],
  ])('sends every reference to %s', async (_, key) => {
    const { model, sent, run } = await open('image', { [key]: links }, [key]);
    expect(model.slots).toEqual({ references: { key, accept: 'image', max: 8, required: true, list: true } });
    const references = [file('one'), file('two')];
    expect(mediaConflict(model, { references })).toBe('');
    await run({ references });
    expect(sent).toEqual([{ prompt: 'at night', [key]: [data('one'), data('two')] }]);
  });

  it('sends the picture to edit to black-forest-labs/flux-kontext-pro', async () => {
    const { model, sent, run } = await open('image', { input_image: link });
    expect(model.slots).toEqual({ references: { key: 'input_image', accept: 'image', max: 1, required: false, list: false } });
    await run({ references: [file('one')] });
    expect(sent).toEqual([{ prompt: 'at night', input_image: data('one') }]);
  });

  it('sends the start and end frames to google/veo-3.1', async () => {
    const { model, sent, run } = await open('video', { image: link, last_frame: link, reference_images: links });
    expect(mediaConflict(model, { start: file('first'), end: file('last') })).toBe('');
    await run({ start: file('first'), end: file('last') });
    expect(sent).toEqual([{ prompt: 'at night', image: data('first'), last_frame: data('last') }]);
  });

  it('sends the picture and the recording to bytedance/omni-human', async () => {
    const { model, sent, run } = await open('video', { image: link, audio: link }, ['image', 'audio']);
    expect(missing({ model, prompt: '', start: file('face') })).toBe('b needs a sound file.');
    await run({ start: file('face'), audio: file('voice', 'audio/wav') });
    expect(sent).toEqual([{ prompt: 'at night', image: data('face'), audio: data('voice', 'audio/wav') }]);
  });

  it('sends the clip and the person to wan-video/wan-2.2-animate-replace', async () => {
    const { model, sent, run } = await open('video', { video: link, character_image: link }, ['video', 'character_image']);
    expect(missing({ model, prompt: '', references: [file('face')] })).toBe('b needs a video to work from.');
    await run({ video: file('clip', 'video/mp4'), references: [file('face')] });
    expect(sent).toEqual([{ prompt: 'at night', video: data('clip', 'video/mp4'), character_image: data('face') }]);
  });

  it('sends reference clips and sounds to bytedance/seedance-2.0 as lists', async () => {
    const { sent, run } = await open('video', { reference_videos: links, reference_audios: links });
    await run({ video: file('clip', 'video/mp4'), audio: file('beat', 'audio/wav') });
    expect(sent).toEqual([{ prompt: 'at night', reference_videos: [data('clip', 'video/mp4')], reference_audios: [data('beat', 'audio/wav')] }]);
  });

  it('does not ask for a file where a model only has a switch', async () => {
    const { model } = await open('video', { audio: { type: 'boolean' } });
    expect(model.slots).toEqual({});
  });
});
