import { afterEach, expect, it, vi } from 'vitest';
import { runJob } from '../src/vendor/massless/image-ai.js';

class WorkerHarness {
  static started: WorkerHarness[] = [];
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage!: (event: {data: object}) => void;
  constructor() { WorkerHarness.started.push(this); }
  complete(result: string) {
    this.onmessage({ data: { id: this.postMessage.mock.lastCall![0].id, type: 'done', result } });
  }
}

afterEach(() => { vi.unstubAllGlobals(); });
it('stops one picture job, ignores stale messages and keeps queued work', async () => {
  vi.stubGlobal('Worker', WorkerHarness);
  const first = new AbortController(), second = new AbortController();
  const a = runJob('upscale', {}, { signal:first.signal });
  const b = runJob('remove-bg', {}, { signal:second.signal });
  const c = runJob('erase', {});
  expect(WorkerHarness.started).toHaveLength(1);
  const worker = WorkerHarness.started[0]!;
  second.abort();
  await expect(b).rejects.toMatchObject({name:'AbortError'});
  expect(worker.terminate).not.toHaveBeenCalled();
  first.abort();
  await expect(a).rejects.toMatchObject({name:'AbortError'});
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  worker.complete('stale');
  const next = WorkerHarness.started[1]!;
  expect(next.postMessage.mock.lastCall![0].type).toBe('erase');
  next.complete('good');
  await expect(c).resolves.toBe('good');
});
