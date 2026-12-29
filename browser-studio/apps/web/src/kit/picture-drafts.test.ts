import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { deletePictureDraft, pictureDrafts, readPictureDraft, savePictureDraft } from './picture-drafts.tsx';

it('isolates tools, preserves blobs and history, and reopens just the latest saved version', async ()=>{
  const photo = new Blob(['original'],{type:'image/png'});
  const id = await savePictureDraft('retouch',undefined,'test',{photo,history:['box']});
  await savePictureDraft('retouch',id,'test',{photo,history:['box','brush']});
  const drafts = await pictureDrafts('retouch');
  expect(drafts).toHaveLength(1);
  expect(await pictureDrafts('layers')).toHaveLength(0);
  const reopened = await readPictureDraft<{photo:Blob;history:string[]}>(id);
  expect(await reopened?.photo.text()).toBe('original');
  expect(reopened?.history).toEqual(['box','brush']);
  await deletePictureDraft('retouch',id);
  expect(await pictureDrafts('retouch')).toEqual([]);
  expect(await readPictureDraft(id)).toBeUndefined();
});
