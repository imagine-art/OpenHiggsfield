import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { CreativeDraft } from '../../kit/creative-draft.ts';

it('restores exact settings and the file after close, and keeps edits reversible', async () => {
  const start = { strength:90, look:'entrance' };
  const first = new CreativeDraft('test-look', start);
  const file = {name:'my upload', blob:new Blob(['pixels'],{type:'image/png'})};
  first.change({strength:20}, undefined, file);
  first.change({look:'noon'});
  await first.save();
  first.change({strength:2}, undefined, null);
  expect(first.read().file).toBeUndefined();
  first.undo();
  expect(first.read().file).toBe(file);
  first.undo();
  expect(first.read().fields.look).toBe('entrance');
  first.redo();
  expect(first.read().fields.look).toBe('noon');
  const fresh = new CreativeDraft('test-look', start);
  await fresh.reopen();
  expect(fresh.read().fields).toEqual({strength:20,look:'noon'});
  expect(await fresh.read().file?.blob.text()).toBe('pixels');
  fresh.undo();
  expect(fresh.read().fields).toEqual(start);
  expect(fresh.read().file).toBeUndefined();
  fresh.change({strength:5});
  expect(fresh.canRedo()).toBe(false);
});

it('keeps different documents apart and groups continuous typing by field', async () => {
  const prompt = new CreativeDraft('test-prompt', {subject:'Sun',light:'Dawn'});
  await expect(prompt.reopen()).rejects.toThrow('No draft');
  prompt.change({subject:'Moon'}, 'subject');
  prompt.change({subject:'Moonrise'}, 'subject');
  prompt.change({light:'Evening'}, 'light');
  prompt.undo();
  expect(prompt.read().fields).toEqual({subject:'Moonrise',light:'Dawn'});
  prompt.undo();
  expect(prompt.canUndo()).toBe(false);
  expect(prompt.read().fields.subject).toBe('Sun');
});
