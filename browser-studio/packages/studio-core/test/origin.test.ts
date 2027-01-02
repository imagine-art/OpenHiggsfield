import 'fake-indexeddb/auto';
import type { Creation } from '@openhiggsfield/contracts';
import { expect, it } from 'vitest';
import { addCreation, aiUse, annotateFiles, creations, removeCreation } from '../src/index.ts';

const file = (id: string, more: Partial<Creation> = {}): Creation => ({ id, kind: 'image', status: 'done', prompt: '', provider: 'on-device', model: '', modelName: '', from: 'image', createdAt: 1, ...more });
const use = (item: Creation, ...others: Creation[]) => aiUse(item, id => others.find(c => c.id === id));
const photo = file('photo', { from: 'upload' }), made = file('made', { provider: 'fal', model: 'm' });

it('knows what a model made from words, and what it changed', () => {
  expect(use(made)).toBe('generated');
  expect(use(file('a', { provider: 'fal', sourceIds: ['photo'] }), photo)).toBe('edited');
  expect(use(file('a', { provider: 'fal', sourceIds: ['made'] }), made)).toBe('generated');
});
it('follows AI files through edits, and stays silent without a record', () => {
  const cut = file('cut', { from: 'editor', sourceIds: ['photo', 'made'] });
  expect(use(cut, photo, made)).toBe('edited');
  expect(use(file('again', { sourceIds: ['cut'] }), cut, photo, made)).toBe('edited');
  expect(use(file('b', { sourceIds: ['photo'] }), photo)).toBeUndefined();
  expect(use(photo)).toBeUndefined();
  expect(use(file('voice', { provider: 'computer-voice', kind: 'audio' }))).toBeUndefined();
  expect(use(file('copy', { provider: '' }))).toBeUndefined();
});
it('does not hang on files that name each other', () => {
  const a = file('a', { sourceIds: ['b'] }), b = file('b', { sourceIds: ['a'] });
  expect(use(a, a, b)).toBeUndefined();
});
it('follows the choice of the user, also in later edits', () => {
  expect(use({ ...made, ai: 'none' })).toBe('none');
  expect(use(file('x', { sourceIds: ['made'] }), { ...made, ai: 'none' })).toBeUndefined();
  expect(use(file('x', { sourceIds: ['photo'] }), { ...photo, ai: 'generated' })).toBe('edited');
});
it('remembers AI in an export after its sources are deleted', async () => {
  const blob = new Blob(['x'], { type: 'image/png' });
  const clip = await addCreation(blob, { kind: 'image', prompt: '', from: 'image', modelName: 'M', provider: 'fal', model: 'm' });
  const movie = await addCreation(blob, { kind: 'video', prompt: '', from: 'editor', modelName: 'Editing Room', sourceIds: [clip.id] });
  await removeCreation(clip.id);
  expect(aiUse(creations.find(movie.id)!, creations.find)).toBe('edited');
  await annotateFiles([movie.id], { ai: 'none' });
  expect(creations.find(movie.id)!.ai).toBe('none');
});
