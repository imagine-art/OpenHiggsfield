import { asset } from '@openhiggsfield/studio-core';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { ending, save } from './media.ts';

/** The manifest keeps stable IDs even when several versions share one file. */
export async function referenceZip(document: object, assetIds: string[], extras: Record<string, Blob> = {}) {
  const files: Zippable = {};
  const media: Record<string, { file: string; type: string }> = {};
  let total = 0;
  async function append(file: string, blob: Blob) {
    total += blob.size;
    if (total > 384 * 1024 * 1024) throw Error('This export is over 384 MB. Export a smaller set of pictures or shorter clips.');
    files[file] = new Uint8Array(await blob.arrayBuffer());
  }
  for (const id of new Set(assetIds)) {
    const blob = await asset(id);
    if (!blob) throw Error('A picture or clip is missing. Restore it from Library or remove it before exporting.');
    const file = 'media/' + (Object.keys(media).length + 1) + '.' + ending(blob.type);
    media[id] = { file, type: blob.type };
    await append(file, blob);
  }
  for (const [file, blob] of Object.entries(extras)) await append(file, blob);
  files['details.json'] = strToU8(JSON.stringify({ document, media }, null, 2));
  return zipSync(files, { level: 0 });
}

export async function exportReferences(name: string, document: object, ids: string[], extras?: Record<string, Blob>) {
  const zip = await referenceZip(document, ids, extras);
  save(new Blob([new Uint8Array(zip)], { type: 'application/zip' }), name + '.zip');
}
