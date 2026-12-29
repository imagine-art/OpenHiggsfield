import { expect, it, vi } from 'vitest';
import { comfyui, fill, inspectWorkflow, LOCAL_MODELS } from '../src/adapters/comfyui.ts';
import { wanEdit, wanVace } from '../src/adapters/wan-vace.ts';
import type { MediaInput } from '@openhiggsfield/contracts';

const send = async (media?: MediaInput) => media!.name!;
const still = (name: string) => ({ name, blob: new Blob(['image'], { type: 'image/png' }) });
const clip = (name: string) => ({ name, blob: new Blob(['frames'], { type: 'video/mp4' }) });
const request = { model: wanVace, prompt: 'Slow turn', seed: 137, duration: '3' };

it('uses the VACE sampler for silent generation and trims to the selected seconds', async () => {
  const g = await fill(request, send);
  expect(g['6']!.inputs.text).toBe(request.prompt);
  expect(g['37']!.inputs.unet_name).toBe('wan2.1_vace_1.3B_fp16.safetensors');
  expect(g['3']!.inputs.seed).toBe(137);
  expect(g['50']!.inputs).toMatchObject({ length: 49, width: 512, height: 288 });
  expect(g.rendered!.inputs.length).toBe(48);
  expect(g['55']!.inputs).toEqual({ images: ['rendered', 0], fps: 16 });
  expect(g['56']!.inputs.format).toBe('mp4');
  expect(JSON.stringify(g)).not.toContain('LoRA');
  const report = await inspectWorkflow(wanVace);
  expect(report.files.map(f => f.source?.license)).toEqual(['Apache-2.0', 'Apache-2.0', 'Apache-2.0']);
});

it('uses both endpoints for conditioning, locks both on export and trims a supplied soundtrack', async () => {
  const audio = { name: 'spoken.wav', blob: new Blob(['sound'], { type: 'audio/wav' }) };
  const g = await fill({ ...request, start: still('a'), end: still('b'), audio, aspect: '9:16' }, send);
  expect(g.first!.inputs.image).toBe('a');
  expect(g.last!.inputs.image).toBe('b');
  expect(g['50']!.inputs).toMatchObject({ width: 288, height: 512, control_masks: ['whiteAreas', 0], control_video: ['pictures', 0] });
  expect(g.between!.inputs.batch_size).toBe(47);
  expect(g.synthesize!.inputs).toMatchObject({ batch_size: 47, color: 0xffffff });
  expect(g.rendered!.inputs).toMatchObject({ batch_index: 1, length: 46 });
  expect(g.lockFirst!.inputs.image1).toEqual(['firstSize', 0]);
  expect(g.lockLast!.inputs.image2).toEqual(['lastSize', 0]);
  expect(g['55']!.inputs).toMatchObject({ images: ['lockLast', 0], audio: ['trimSound', 0] });
  expect(g.trimSound!.inputs.duration).toBe(3);
  expect(g.sound!.inputs.audio).toBe('spoken.wav');
  await expect(fill({ ...request, end: still('only') }, send)).rejects.toThrow('first');
});

it('routes a reference as guidance and removes its extra latent frame', async () => {
  const g = await fill({ ...request, references: [still('look')] }, send);
  expect(g.reference!.inputs.image).toBe('look');
  expect(g['50']!.inputs.reference_image).toEqual(['reference', 0]);
  expect(g['50']!.inputs.control_video).toBeUndefined();
  expect(g.trimGuide!.inputs.trim_amount).toEqual(['50', 3]);
  expect(g['8']!.inputs.samples).toEqual(['trimGuide', 0]);
  expect(g.lockFirst).toBeUndefined();
});

it('accepts independent shot and mask clips, preserving the exact video editing window length', async () => {
  const input = { ...request, model: wanEdit, video: clip('source'), mask: clip('mask'), references: [still('look')],
    extras: { frames: '17', width: '480', height: '320', strength: '0.5' } };
  const g = await fill(input, send);
  expect(g.source!.inputs.file).toBe('source');
  expect(g.mask!.inputs.file).toBe('mask');
  expect(g.whiteAreas!.inputs.image).toEqual(['maskFrames', 0]);
  expect(g['50']!.inputs).toMatchObject({ width: 480, height: 320, length: 17, strength: 0.5,
    control_video: ['sourceFrames', 0], control_masks: ['whiteAreas', 0], reference_image: ['reference', 0] });
  expect(g.rendered!.inputs.length).toBe(17);
  const refused = vi.fn(send);
  await expect(fill({ ...input, extras: { frames: '6' } }, refused)).rejects.toThrow('five seconds');
  expect(refused).not.toHaveBeenCalled();
});

it('applies the local generated-sound switch to every LTX input mode', async () => {
  const model = LOCAL_MODELS.find(m => m.id === 'video')!;
  for (const attachments of [{}, { start: still('a') }, { start: still('a'), end: still('b') }]) {
    const data = { ...request, model, ...attachments };
    expect((await fill({ ...data, sound: false }, send))['25']!.inputs.audio).toBeUndefined();
    expect((await fill({ ...data, sound: true }, send))['25']!.inputs.audio).toEqual(['24', 0]);
  }
});

it('targets the exact accepted ID when stopped during submission, never clearing other jobs', async () => {
  const controller = new AbortController();
  const actions: unknown[] = [];
  const fetcher: typeof fetch = async (url, init) => {
    const { pathname } = new URL(String(url));
    if (pathname.startsWith('/object_info/')) return Response.json({ [pathname.split('/').at(-1)!]: {} });
    if (pathname === '/prompt') {
      controller.abort();
      return Response.json({ prompt_id: 'this-shot' });
    }
    if (init?.body) actions.push([pathname, JSON.parse(String(init.body))]);
    return Response.json({ queue_running: [[1, 'this-shot']], queue_pending: [[2, 'other']] });
  };
  const onAccepted = vi.fn();
  await expect(comfyui.generate(request, { url: 'http://127.0.0.1:8188', key: '', signal: controller.signal, fetch: fetcher, onAccepted }))
    .rejects.toThrow('Stop requested');
  expect(onAccepted).toHaveBeenCalledWith({ id: 'this-shot', kind: 'video' });
  expect(actions).toEqual([['/queue', { delete: ['this-shot'] }], ['/interrupt', { prompt_id: 'this-shot' }]]);
});
