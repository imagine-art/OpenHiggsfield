import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import type { Board, Creation } from '@openhiggsfield/contracts';
import { LOCAL_MODELS, pixelArt } from '@openhiggsfield/providers';
import { asset, creations, deleteForever, elements, generate, keep, moveToTrash } from '@openhiggsfield/studio-core';
import { strFromU8, unzipSync } from 'fflate';
import { describeElements, elementPictures, mentioned, nameTaken } from '../../kit/mentions.ts';
import { checkpoint, snapshot } from '../../kit/reference-book.tsx';
import { referenceZip } from '../../kit/reference-export.ts';
import { historyFor } from '../../kit/reference-history.tsx';
import { libraryPicture } from '../../kit/reference-media.ts';
import { acceptsCast, blank, castPlan, reviewShot, saveVersion, type Cast } from './cast.ts';

const board: Board = { id:'board', name:'Look', note:'Dawn', palette:['#00cc88'], imageIds:['boat'], createdAt:1 };
const source: Cast = { ...blank(), name:'Mira Lake', about:'Silver braid', wardrobe:'Blue jacket', imageIds:['front','side'], board, sheets:['sheet'] };

it('versions references, attached sheets and looks without recursively nesting versions or breaking old names', () => {
  const first = saveVersion(undefined,source);
  const next = saveVersion(first, { ...snapshot<Cast>(first), name:'Mira', imageIds:['new'], board:{...board, note:'Dusk'}, sheets:[] });
  const restored = saveVersion(next, next.versions![0]!.value);
  expect(restored.id).toBe(source.id);
  expect(restored.versions).toHaveLength(3);
  expect(restored.imageIds).toEqual(source.imageIds);
  expect(restored.sheets).toEqual(['sheet']);
  expect(restored.board?.note).toBe('Dawn');
  expect(restored.versions![1]!.value).not.toHaveProperty('versions');
  expect(nameTaken('Mira', [restored])).toBe(true);
  expect(mentioned('@Mira-Lake strolls', [next])).toEqual([next]);
  expect(mentioned('@Mira-Lakeside strolls', [next])).toHaveLength(0);
  expect(describeElements('@Mira strolls', [restored])).toContain('Mira Lake strolls');
});

it('keeps exactly the current board after undo, redo, checkpoint, edits and restoration', () => {
  const log = historyFor(board);
  log.change({ ...board, note:'Dusk' });
  const first = checkpoint(log.current());
  log.change({ ...board, imageIds:[], palette:[] });
  const second = checkpoint(log.current(), first.versions);
  expect(log.undo()).toEqual(first.versions![0]!.value);
  expect(log.redo()).toEqual(snapshot(second));
  log.change(second.versions![0]!.value);
  expect(log.current().imageIds).toEqual(['boat']);
  expect(log.current().note).toBe('Dusk');
});

it('respects the reference limits and pins the look and wardrobe in scene and sheet instructions', () => {
  const model = LOCAL_MODELS.find(m => m.id === 'edit')!;
  expect(acceptsCast(model)).toBe(true);
  expect(acceptsCast(pixelArt)).toBe(false);
  const scene = castPlan(source,model,'Ferry stop',false);
  expect(scene.ids).toEqual(['front','side','sheet']);
  expect(scene.prompt).toContain('Blue jacket');
  expect(scene.prompt).toContain('Dawn');
  expect(scene.prompt).toContain('#00cc88');
  const sheet = castPlan(source,model,'',true);
  expect(sheet.ids).toEqual(['front','side']);
  expect(sheet.prompt).toContain('side and back views');
});

it('retains the exact original in the archive and an older revision after its library record is purged', async () => {
  const id = await keep(new Blob(['image-data'], { type:'image/png' }));
  const original = await libraryPicture(id,'Original');
  const first = saveVersion(undefined,{ ...source, imageIds:[id] });
  const changed = saveVersion(first, { ...source, imageIds:[] });
  await elements.save(changed);
  await moveToTrash([original.id]);
  await deleteForever(original.id);
  expect(await (await asset(id))!.text()).toBe('image-data');
  const data = unzipSync(await referenceZip(changed, [id,id]));
  const index = JSON.parse(strFromU8(data['details.json']!));
  expect(index.document.versions[0].value.imageIds).toEqual([id]);
  expect(Object.keys(index.media)).toEqual([id]);
  expect(strFromU8(data[index.media[id].file]!)).toEqual('image-data');
});

it('records the reference as local lineage without exposing local IDs to an image provider', async () => {
  const model = LOCAL_MODELS.find(m => m.id === 'edit')!;
  const id = await keep(new Blob(['portrait'],{type:'image/png'}));
  const parent = await libraryPicture(id,'Mira');
  const refs = await elementPictures([{ ...source,imageIds:[id] }],1);
  let exposed = true;
  const output = await generate({model, prompt:'Walk', references:refs}, {
    id:'reference-test', name:'Local', about:'Reference job', needs:'none', local:true, inBrowser:true, makes:['image'],
    models:async () => [model],
    generate:async request => {
      exposed = Boolean(request.references?.[0]?.assetId);
      return [{kind:'image',blob:new Blob(['response'],{type:'image/png'})}];
    }
  }, {key:'',url:''}, 'character/' + source.id + '/1/scene');
  expect(exposed).toBe(false);
  expect(output.sourceIds).toEqual([parent.id]);
  const shot = reviewShot(creations.find(output.id)!,id,parent.id);
  expect(shot.reference).toBe(id);
  expect(shot.source?.sourceIds).toContain(shot.referenceSource);
  expect(shot.verdict).toBe('review');
  expect(() => reviewShot({status:'running'} as Creation,id)).toThrow();
  expect(() => reviewShot(parent,id)).toThrow();
});
