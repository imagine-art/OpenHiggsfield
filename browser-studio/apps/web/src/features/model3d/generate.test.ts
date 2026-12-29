import { afterEach, expect, it, vi } from 'vitest';
import { cloud, readOutput } from './generate.ts';

function stream(...parts: (string | number[])[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(typeof part === 'string' ? new TextEncoder().encode(part) : new Uint8Array(part));
      controller.close();
    },
  });
}
afterEach(() => vi.unstubAllGlobals());
it('decodes runner updates split anywhere without corrupting binary data', async () => {
  const report = vi.fn();
  const blob = await readOutput(stream('{"st','age":"Loading"}\n{"size":', '6}\n', [103,108,84,70,10,255]), report);
  expect(report).toHaveBeenCalledWith('Loading');
  expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([103,108,84,70,10,255]);
});
it('rejects failed, oversized and partial results', async () => {
  await expect(readOutput(stream('{"error":"Out of memory"}\n'), vi.fn())).rejects.toThrow('Out of memory');
  await expect(readOutput(stream('{"size":4}\nGL'), vi.fn())).rejects.toThrow('incomplete');
  await expect(readOutput(stream('{"size":4}\nMORE!'), vi.fn())).rejects.toThrow('larger');
});
it('resumes through the SDK without reordering or passing credentials to the file host', async () => {
  const transfers: string[] = [];
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input);
    transfers.push((init.method ?? 'GET') + ' ' + url.pathname);
    if (url.host === 'example.invalid') {
      expect(new Headers(init.headers).has('authorization')).toBe(false);
      return new Response('download');
    }
    return Response.json({ code: 0, data: {
      task_id: 'saved', status: 'success', progress: 100, output: { model_url: 'https://example.invalid/example.glb' },
    } });
  });
  const report = vi.fn();
  const file = await cloud('test-only', { resume: 'saved', photos: {}, textured: true, faceLimit: 5000 }, new AbortController().signal, report, vi.fn());
  expect(await file.text()).toEqual('download');
  expect(transfers).toEqual(['GET /v3/tasks/saved', 'GET /example.glb']);
  expect(report).toHaveBeenCalledWith(expect.stringContaining('100%'));
});
it('never resubmits a billable task on an uncertain response', async () => {
  const transport = vi.fn(async () => { throw new Error('Network failure'); });
  vi.stubGlobal('fetch', transport);
  await expect(cloud('test-only', { prompt: 'vase', photos: {}, textured: true, faceLimit: 5000 },
    new AbortController().signal, vi.fn(), vi.fn())).rejects.toThrow('before submitting again');
  expect(transport).toHaveBeenCalledTimes(1);
});
