import { expect, it, vi } from 'vitest';
import { identityGraph, matchAdapter, portrait, resumeIdentity, trainIdentity, turboBase, type IdentitySettings } from '../src/adapters/identity.ts';

const s: IdentitySettings = { provider: 'comfyui', checkpoint: 'sdxl.safetensors', name: 'RinT7', caption: 'RinT7, a person', steps: 300 };
const base = { url: 'http://localhost:8188', key: '', pause: 0 };
const filename = 'RinT7_300_steps_00001_.safetensors';
const input = { authorized: true, files: Array.from({ length: 10 }, (_, n) => new File(['portrait' + n], n + '.jpg', { type: 'image/jpeg' })), archive: new Blob(['zip']) };

it('requires permission and an approved transfer before any training upload', async () => {
  const fetch = vi.fn(), approveTransfer = vi.fn(() => false);
  const c = { ...base, fetch, approveTransfer, key: 'fixture' };
  await expect(trainIdentity(c, s, { ...input, authorized: false })).rejects.toThrow(/permission/);
  await expect(trainIdentity(c, { ...s, provider: 'fal' }, input)).rejects.toThrow(/Turbo/);
  await expect(trainIdentity(c, { ...s, provider: 'fal', checkpoint: turboBase }, input)).rejects.toThrow(/Cancelled/);
  expect(approveTransfer).toHaveBeenCalledTimes(1);
  expect(fetch).not.toHaveBeenCalled();
});

it('collects the actual saved filename after reload without posting a second training job', async () => {
  const result = { example: { outputs: { save: { files: [{ filename, subfolder: 'loras', type: 'output' }] } }, status: { completed: true } } };
  const fetch = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) => Response.json(result));
  const path = await resumeIdentity({ ...base, fetch }, s, { id: 'example' });
  expect(path).toBe('output/loras/' + filename);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0]![1]?.method).toBe('GET');
  const exact = 'my-subfolder/' + filename;
  expect(matchAdapter({ ...s, path }, [exact, 'wrong.safetensors'])).toBe(exact);
  expect(() => matchAdapter({ ...s, path }, [exact, filename])).toThrow();
  expect(() => matchAdapter({ ...s, path }, [filename.replace('00001', '00002')])).toThrow();
  const graph = identityGraph(s.checkpoint, exact, 'a portrait', 0.8);
  expect(graph.base.inputs.ckpt_name).toBe(s.checkpoint);
  expect(graph.identity.inputs).toMatchObject({ model: ['base', 0], lora_name: exact, strength_model: 0.8 });
  expect(graph.sample.inputs.model).toEqual(['identity', 0]);
});

it('only interrupts the accepted local training job', async () => {
  const task = new AbortController();
  task.abort();
  const fetch = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) => Response.json({ queue_running: [[1, 'other']] }));
  await expect(resumeIdentity({ ...base, signal: task.signal, fetch }, s, { id: 'example' })).rejects.toThrow(/Stop requested/);
  expect(fetch.mock.calls.map(([u]) => String(u))).toEqual([base.url + '/queue', base.url + '/queue']);
  expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({ delete: ['example'] });
});

it('passes authorized weights to the matching hosted sampler and keeps the key off media requests', async () => {
  const remote = { ...s, provider: 'fal' as const, checkpoint: turboBase };
  const answer = 'https://queue.fal.run/fal-ai/z-image/requests/abc';
  const job = { status_url: answer + '/status', response_url: answer, cancel_url: answer + '/cancel' };
  const data = 'https://cdn.example.org/portraits.zip', path = 'https://cdn.example.org/adapter.safetensors';
  const replies = [
    Response.json({ upload_url: data, file_url: data }), new Response(), Response.json(job), Response.json({ status: 'COMPLETED' }),
    Response.json({ diffusers_lora_file: { url: path } }), Response.json(job), Response.json({ status: 'COMPLETED' }),
    Response.json({ images: [{ url: 'https://cdn.example.org/file.png' }] }), new Response('image'),
  ];
  const fetch = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) => replies.shift()!);
  const approveTransfer = vi.fn(() => true);
  const c = { ...base, fetch, approveTransfer, key: 'fixture' };
  const saved = await trainIdentity(c, remote, input);
  expect(saved).toBe(path);
  expect(await (await portrait(c, { ...remote, path: saved }, 'at the beach', 0.9)).text()).toBe('image');
  expect(approveTransfer).toHaveBeenCalledTimes(2);
  const calls = fetch.mock.calls;
  expect(JSON.parse(String(calls[2]![1]?.body))).toMatchObject({ image_data_url: data, default_caption: s.caption, steps: 300, training_type: 'content' });
  expect(calls[5]![0]).toBe('https://queue.fal.run/fal-ai/z-image/turbo/lora');
  expect(JSON.parse(String(calls[5]![1]?.body))).toMatchObject({ loras: [{ path, scale: 0.9 }] });
  for (const i of [1, 8]) expect(JSON.stringify(calls[i]![1]?.headers)).not.toContain('fixture');
});

it('rejects mismatched model metadata before uploading and keeps the job handle on mid-submit cancel', async () => {
  const mismatch = vi.fn(async () => Response.json({ 'modelspec.architecture': 'stable-diffusion-v1' }));
  await expect(trainIdentity({ ...base, fetch: mismatch }, s, { ...input, family: 'sdxl' })).rejects.toThrow(/different model/);
  expect(mismatch).toHaveBeenCalledTimes(1);
  const task = new AbortController();
  const accepted = vi.fn();
  const fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const name = path.split('/').at(-1)!;
    if (path.includes('/view_metadata')) return Response.json({ 'modelspec.architecture': 'stable-diffusion-xl-v1-base' });
    if (path.includes('/object_info')) return Response.json({ [name]: { input: { required: { ckpt_name: [[s.checkpoint]] } } } });
    if (path === '/upload/image') return Response.json({ name: 'portrait.jpg' });
    if (path === '/prompt') {
      task.abort();
      expect(init!.signal!.aborted).toBe(false);
      return Response.json({ prompt_id: 'my-training' });
    }
    return Response.json({ queue_running: [[1, 'my-training']] });
  });
  await expect(trainIdentity({ ...base, signal: task.signal, onAccepted: accepted, fetch }, s, { ...input, family: 'sdxl' })).rejects.toThrow(/Stop requested/);
  expect(accepted).toHaveBeenCalledWith({ id: 'my-training' });
  expect(fetch.mock.calls.at(-1)![0]).toBe(base.url + '/interrupt');
  expect(JSON.parse(String(fetch.mock.calls.at(-1)![1]?.body))).toEqual({ prompt_id: 'my-training' });
});
