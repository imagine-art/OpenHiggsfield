import 'fake-indexeddb/auto';
import { createStore, get, set, type UseStore } from 'idb-keyval';
import { expect, it, vi } from 'vitest';
import { sharedDraft } from './shared-draft.ts';

let storage: UseStore | undefined;
const store = () => storage ??= createStore('shared-draft-test', 'drafts');
const tab = (key: string) => sharedDraft<{ text: string }>(store, 'shared-draft-test', key);

it('opens a draft saved before revisions existed and shows its edits in the other tab', async () => {
  await set('old', { text: 'saved earlier' }, store());
  const a = tab('old'), b = tab('old');
  const shown = vi.fn();
  const stop = b.follow(shown), leave = a.follow(() => {});
  expect(await a.load()).toEqual({ text: 'saved earlier' });
  await b.load();
  expect(await a.save({ text: 'from A' })).toBe(true);
  await vi.waitFor(() => expect(shown).toHaveBeenCalledExactlyOnceWith({ text: 'from A' }));
  expect(await b.save({ text: 'from A, then B' })).toBe(true);
  expect(await get('old', store())).toEqual({ text: 'from A, then B' });
  stop(); leave();
});

it('never writes over a copy this tab has not seen, and hands that copy over instead', async () => {
  const a = tab('stale'), b = tab('stale');
  await a.load(); await b.load();
  expect(await a.save({ text: 'new chapter' })).toBe(true);
  const shown = vi.fn();
  const stop = b.follow(shown);
  expect(await b.save({ text: 'title typed in an old copy' })).toBe(false);
  expect(await get('stale', store())).toEqual({ text: 'new chapter' });
  expect(shown).toHaveBeenCalledWith({ text: 'new chapter' });
  expect(await b.save({ text: 'new chapter and title' })).toBe(true);
  stop();
});

it('keeps quick edits of one tab in order without treating them as a conflict', async () => {
  const a = tab('fast');
  await a.load();
  const last = { text: 'abc' };
  expect(await Promise.all([a.save({ text: 'a' }), a.save({ text: 'ab' }), a.save(last)])).toEqual([true, true, true]);
  expect(await get('fast', store())).toEqual(last);
});

it('does not announce a copy that it only received, so two tabs never answer each other forever', async () => {
  const a = tab('quiet'), b = tab('quiet');
  const seenByA = vi.fn();
  const leave = a.follow(seenByA);
  const stop = b.follow(value => void b.save(value));
  await a.load(); await b.load();
  await a.save({ text: 'once' });
  await new Promise(resolve => setTimeout(resolve, 60));
  expect(seenByA).not.toHaveBeenCalled();
  stop(); leave();
});

it('saves the open panel of one tab without telling the others, and never over their work', async () => {
  type Row = { work: object; panel: string };
  const row = () => sharedDraft<Row>(store, 'shared-draft-test', 'view', {
    same: (a, b) => a.work === b.work, also: value => [['view/title', value.panel]],
  });
  const a = row(), b = row();
  const work = { text: 'story' };
  await a.load(); await a.save({ work, panel: 'cast' });
  await b.load();
  const shown = vi.fn();
  const stop = b.follow(shown);
  expect(await a.save({ work, panel: 'style' })).toBe(true);
  expect(await get('view', store())).toEqual({ work, panel: 'style' });
  expect(await get('view/title', store())).toBe('style');
  await new Promise(resolve => setTimeout(resolve, 40));
  expect(shown).not.toHaveBeenCalled();
  expect(await b.save({ work: { text: 'story, part two' }, panel: 'cast' })).toBe(true);
  expect(await a.save({ work, panel: 'cast' })).toBe(true);
  expect(await get('view', store())).toEqual({ work: { text: 'story, part two' }, panel: 'cast' });
  stop();
});

it('leaves news alone during an export and hands it over with the next save', async () => {
  const a = tab('export'), b = tab('export');
  const start = { text: 'start' };
  await a.load(); await a.save(start);
  await b.load();
  let exporting = true;
  const shown = vi.fn();
  const stop = b.follow(shown, () => !exporting), leave = a.follow(() => {});
  await a.save({ text: 'later' });
  await new Promise(resolve => setTimeout(resolve, 40));
  expect(shown).not.toHaveBeenCalled();
  exporting = false;
  expect(await b.save({ text: 'start, edited' })).toBe(false);
  expect(shown).toHaveBeenCalledExactlyOnceWith({ text: 'later' });
  stop(); leave();
});

it('can save again after storage was full', async () => {
  const a = tab('full');
  await a.load();
  await a.save({ text: 'before' });
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  await expect(a.save({ text: 'too big' })).rejects.toThrow();
  IDBObjectStore.prototype.put = put;
  expect(await a.save({ text: 'after' })).toBe(true);
});
