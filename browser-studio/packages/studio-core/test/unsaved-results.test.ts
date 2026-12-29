import 'fake-indexeddb/auto';
import type { ModelSpec, Provider } from '@openhiggsfield/contracts';
import { PlainError } from '@openhiggsfield/contracts';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readAll } from '../src/database.ts';
import { asset, creations, generate, removeCreation, resume } from '../src/index.ts';

const model = { id: 'm', provider: 'p', name: 'M', output: 'video' } as ModelSpec;
const context = { key: '', url: '' };
const clip = (text: string) => ({ kind: 'video' as const, blob: new Blob([text], { type: 'video/mp4' }) });
const provider = (make: Provider['generate'], collect?: Provider['resume']): Provider => ({
  id: 'p', name: 'P', about: '', needs: 'key', local: false, inBrowser: true, makes: ['video'],
  models: async () => [model], generate: make, ...(collect ? { resume: collect } : {}),
});

const add = IDBObjectStore.prototype.add;
/** Refuse the nth file, as a full browser does, until the returned function is called. */
function fillStorage(nth = 1) {
  let full = true;
  let count = 0;
  IDBObjectStore.prototype.add = function (this: IDBObjectStore, ...input: Parameters<typeof add>) {
    if (full && this.name === 'assets' && ++count >= nth) throw new DOMException('Full', 'QuotaExceededError');
    return add.apply(this, input);
  };
  return () => { full = false; };
}
const files = async () => (await readAll<{ id: string }>('assets')).length;
beforeEach(() => creations.items.set([]));
afterEach(() => { IDBObjectStore.prototype.add = add; });

it('keeps a paid result that did not fit and saves it later without asking the service again', async () => {
  const free = fillStorage();
  const collect = vi.fn();
  const p = provider(async (_, c) => { c.onAccepted?.({ id: 'paid' }); return [clip('one')]; }, collect);
  const failed = await generate({ model, prompt: 'x' }, p, context, 'video');
  expect(failed).toMatchObject({ status: 'failed', note: 'resume', handle: { id: 'paid' } });
  free();
  const made = await resume(failed, p, context);
  expect(made).toMatchObject({ id: failed.id, status: 'done' });
  expect(made.handle).toBeUndefined();
  expect(made.error).toBeUndefined();
  expect(await (await asset(made.assetId))!.text()).toBe('one');
  expect(collect).not.toHaveBeenCalled();
});

it('also keeps a result from a service that has no job to come back to', async () => {
  const free = fillStorage();
  const p = provider(async () => [clip('speech')]);
  const failed = await generate({ model, prompt: 'x' }, p, context, 'video');
  expect(failed.note).toBe('resume');
  free();
  expect((await resume(failed, p, context)).status).toBe('done');
});

it('lets go of the files when their job is removed', async () => {
  const free = fillStorage();
  const p = provider(async () => [clip('speech')]);
  const failed = await generate({ model, prompt: 'x' }, p, context, 'video');
  await removeCreation(failed.id);
  free();
  expect(await resume(failed, p, context)).toMatchObject({ status: 'failed', note: '', error: expect.stringContaining('page was closed') });
});

it('saves all files of a job or none, and never twice', async () => {
  const before = await files();
  const free = fillStorage(2);
  const p = provider(async (_, c) => { c.onAccepted?.({ id: 'pair' }); return [clip('first'), clip('second')]; });
  const failed = await generate({ model, prompt: 'x' }, p, context, 'video');
  expect(failed).toMatchObject({ status: 'failed', note: 'resume' });
  expect(failed.assetId).toBeUndefined();
  expect(creations.items.get()).toHaveLength(1);
  expect(await files()).toBe(before);
  free();
  await resume(failed, p, context);
  expect(creations.items.get().map(c => c.status)).toEqual(['done', 'done']);
  expect(await files()).toBe(before + 2);
});

it('offers to collect the job again when the download breaks off', async () => {
  const p = provider(async (_, c) => { c.onAccepted?.({ id: 'far' }); throw new TypeError('network error'); },
    async () => [clip('late')]);
  const failed = await generate({ model, prompt: 'x' }, p, context, 'video');
  expect(failed).toMatchObject({ status: 'failed', note: 'resume', handle: { id: 'far' } });
  expect((await resume(failed, p, context)).status).toBe('done');
});

it('does not offer it when the service ended the job, but does when the user only stopped waiting', async () => {
  const ended = Object.assign(new PlainError('Refused.'), { name: 'FinalError' });
  for (const [error, note] of [[ended, ''], [new DOMException('Stopped', 'AbortError'), 'resume']] as const) {
    const p = provider(async (_, c) => { c.onAccepted?.({ id: 'x' }); throw error; }, async () => [clip('late')]);
    expect((await generate({ model, prompt: 'x' }, p, context, 'video')).note).toBe(note);
  }
});
