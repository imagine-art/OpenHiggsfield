import type { Creation } from '@openhiggsfield/contracts';
import { addCreation, asset, creations, newId } from '@openhiggsfield/studio-core';
import type { Media } from './media.ts';

/** These handoffs use Library record IDs. An existing cast or board asset can be
 * promoted to the Library without storing its bytes twice. */
export async function libraryReference(media: Pick<Media, 'kind'|'name'|'assetId'|'blob'>, from: string) {
  await creations.load();
  const { assetId, kind, name: prompt, blob } = media;
  const info = { kind, prompt, from, modelName: 'Imported' };
  if (!assetId) return addCreation(blob, info);
  const saved = creations.items.get().find(c => c.assetId === assetId && c.kind === kind && c.status === 'done');
  if (saved) return saved;
  const item: Creation = { ...info, assetId, model: '', provider: 'on-device', status: 'done', createdAt: Date.now(), id: newId('made') };
  await creations.save(item);
  return item;
}

export async function libraryPicture(assetId: string, name: string) {
  const blob = await asset(assetId);
  if (!blob?.type.startsWith('image/')) throw Error('This picture is missing. Add it again before continuing.');
  return libraryReference({ assetId, name, blob, kind: 'image' }, 'character');
}
