import { addClip, lengthOf, newEdit, newId, previewAsset, saveAnimatic, setTransition } from '@openhiggsfield/studio-core';

export type Still = { name: string; blob: Blob };

/** Retain both files and the edit in a single database transaction. Nothing is
 * added to the Library until the user actually exports from the Editing Room. */
export async function firstEdit(title: string, photos: readonly [Still, Still]) {
  const text = title.trim();
  if (!text) throw Error('Give your film a title before opening the editor.');
  const temporary = photos.map(photo => previewAsset(photo.blob));
  try {
    let edit = newEdit(text);
    for (const [index, photo] of photos.entries()) {
      edit = addClip(edit, { kind: 'image', name: photo.name, assetId: temporary[index]!.id, full: 60, length: 2.25 });
    }
    edit = setTransition(edit, 0, 'fade', 0.5);
    edit.titles = [{ id: newId('title'), text, start: 0, length: lengthOf(edit) }];
    return await saveAnimatic(edit);
  } finally {
    temporary.forEach(file => file.release());
  }
}
