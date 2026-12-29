import 'fake-indexeddb/auto';
import type { Flow } from '@openhiggsfield/contracts';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { readAll, readOne, write } from '../src/database.ts';
import { addCreation, asset, creations, deleteCanvas, flows, keep, releaseCanvasFiles } from '../src/index.ts';

const png = new Blob(['a picture'], { type: 'image/png' });
const canvas = (id: string, upload: string, result: string): Flow => ({
  id, name: id, updatedAt: 1, edges: [], nodes: [
    { id: id + '_in', type: 'upload', x: 0, y: 0, data: { assetId: upload } },
    { id: id + '_out', type: 'enlarge', x: 300, y: 0, data: { result } },
  ],
});
const saved = async (id: string) => await readOne('assets', id) !== undefined;

beforeAll(() => Promise.all([flows.load(), creations.load()]));
beforeEach(async () => { for (const flow of await readAll<Flow>('flows')) await deleteCanvas(flow.id); });

it('frees the uploads and results of a deleted canvas', async () => {
  const upload = await keep(png), result = await keep(png);
  await flows.save(canvas('one', upload, result));
  await deleteCanvas('one');
  expect(flows.find('one')).toBeUndefined();
  expect(await readOne('flows', 'one')).toBeUndefined();
  expect([await saved(upload), await saved(result)]).toEqual([false, false]);
  expect(await asset(result)).toBeUndefined();
});

it('keeps files that a copy of the canvas or Library still uses', async () => {
  const upload = await keep(png);
  const made = await addCreation(png, { kind: 'image', from: 'image', prompt: 'vase', modelName: 'Model' });
  await flows.save(canvas('one', upload, made.assetId!));
  await flows.save(canvas('copy', upload, made.assetId!));
  await deleteCanvas('one');
  expect(await saved(upload)).toBe(true);
  await deleteCanvas('copy');
  expect(await saved(upload)).toBe(false);
  expect(await saved(made.assetId!)).toBe(true);
});

it.each(['boards', 'edits', 'projects', 'elements', 'trash'] as const)(
  'keeps a file that another tab saved in %s', async table => {
    const upload = await keep(png), result = await keep(png);
    await flows.save(canvas('one', upload, result));
    await write(table, { id: table, nested: [{ assetId: result }] } as { id: string });
    await deleteCanvas('one');
    expect([await saved(upload), await saved(result)]).toEqual([false, true]);
  });

it('keeps a replaced result and a removed file for Undo, then frees them when the canvas closes', async () => {
  const upload = await keep(png), first = await keep(png), second = await keep(png);
  const flow = canvas('one', upload, first);
  await flows.save(flow);
  await flows.save(canvas('one', upload, second));
  expect([await saved(first), await saved(second)]).toEqual([true, true]);
  await releaseCanvasFiles([upload, first, second]);
  expect([await saved(upload), await saved(first), await saved(second)]).toEqual([true, false, true]);
  await flows.save({ ...flow, nodes: canvas('one', upload, second).nodes.slice(1) });
  await releaseCanvasFiles([upload, second]);
  expect([await saved(upload), await saved(second)]).toEqual([false, true]);
  expect(await readOne<Flow>('flows', 'one')).toEqual(flows.find('one'));
});

it('keeps a replaced file that a copy of the canvas still shows', async () => {
  const upload = await keep(png), first = await keep(png), second = await keep(png);
  await flows.save(canvas('one', upload, second));
  await write('flows', canvas('copy', upload, first));
  await releaseCanvasFiles([first]);
  expect(await saved(first)).toBe(true);
});

it('deletes a canvas that another tab already deleted', async () => {
  await flows.save(canvas('one', await keep(png), await keep(png)));
  const { erase } = await import('../src/database.ts');
  await erase('flows', 'one');
  await deleteCanvas('one');
  expect(flows.find('one')).toBeUndefined();
});
