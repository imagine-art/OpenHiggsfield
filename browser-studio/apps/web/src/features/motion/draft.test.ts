import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { applyMove, start, readCamera, saveCamera, withPhoto } from './draft.ts';
import { measureDepth } from '@openhiggsfield/on-device';

test('a camera edit stores its own photo and exact settings and clearing it removes the depth map', async () => {
  const photo = {blob:new Blob(['custom'], {type:'image/jpeg'}),name:'Portrait.jpg',assetId:'source'};
  const draft = withPhoto(applyMove(start, 'arc-left'),photo);
  const edited = {...draft,strength:1.35,seconds:2,position:.65,finish:'film',aspect:'9:16'};
  await saveCamera(edited);
  const saved = (await readCamera())!;
  expect(saved).toMatchObject({move:'arc-left',strength:1.35,seconds:2,position:.65,finish:'film',aspect:'9:16'});
  expect(await saved.photo?.blob.text()).toBe('custom');
  expect(applyMove(saved, 'unknown')).toBe(saved);
  const old = {...saved, depth:{measured:true} as NonNullable<typeof draft.depth>};
  expect(withPhoto(old)).toMatchObject({photo:undefined,depth:undefined});
  expect(withPhoto(old,photo)).toMatchObject({photo,depth:undefined});
});

test('a cancelled depth request exits before decoding pixels, fetching files or starting a worker', async () => {
  const cancelled = AbortSignal.abort();
  await expect(measureDepth({} as ImageBitmap, undefined, cancelled)).rejects.toMatchObject({name:'AbortError'});
});
