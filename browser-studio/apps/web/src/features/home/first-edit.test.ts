import 'fake-indexeddb/auto';
import { asset, creations, edits, lengthOf, exportEditBundle, readEditBundle } from '@openhiggsfield/studio-core';
import { expect, it } from 'vitest';
import { firstEdit } from './first-edit.ts';

const still = (name:string) => ({name, blob:new Blob([name], { type:'image/jpeg' })});
it('saves a timed, editable introduction without passing an example off as a render', async () => {
  const edit = await firstEdit('  Harbour  ', [still('Morning'),still('Night')]);
  expect(edit.name).toBe('Harbour');
  expect(edits.find(edit.id)).toEqual(edit);
  expect(lengthOf(edit)).toBe(4);
  expect(edit.titles[0]).toMatchObject({text:'Harbour', start:0, length:4});
  expect(edit.clips[0]!.transition).toEqual({kind:'fade', length:0.5, to:edit.clips[1]!.id});
  expect(edit.clips[1]!.start).toBe(1.75);
  expect(creations.items.get()).toHaveLength(0);
  for (const clip of edit.clips) expect(await (await asset(clip.assetId))?.text()).toBe(clip.name);
  const reopened = await (await readEditBundle(await exportEditBundle(edit))).importCopy();
  expect(reopened.clips.map(c => c.name)).toEqual(['Morning', 'Night']);
  expect(reopened.titles.map(t => t.text)).toEqual(['Harbour']);
});

it('keeps empty projects out of recent edits', async () => {
  const count = edits.items.get().length;
  await expect(firstEdit(' ', [still('Left'),still('Right')])).rejects.toThrow('title');
  expect(edits.items.get()).toHaveLength(count);
});
