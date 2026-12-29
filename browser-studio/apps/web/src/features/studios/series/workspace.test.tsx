// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { addTake, begin, signature, type Series } from './script.ts';
import { projectDraft, useWorkspace } from './workspace.tsx';

afterEach(cleanup);
const tab = (kind:string) => renderHook(()=>useWorkspace<Series>(kind,()=>begin(false),false)).result;
const settle = () => act(()=>new Promise(resolve=>setTimeout(resolve,60)));

it('shows the work of another tab, keeps its own open scene and stops when both agree', async()=>{
  const a = tab('pair');
  await waitFor(()=>expect(a.current.canOpen).toBe(true));
  const b = tab('pair');
  await waitFor(()=>expect(b.current.canOpen).toBe(true));
  act(()=>b.current.edit.change(now=>({...now,view:{episode:1,scene:0,tab:'cast'}}),false));
  await settle();
  expect(a.current.doc.view).toBeUndefined();
  act(()=>a.current.edit.change(now=>({...now,title:'Harbour'})));
  await waitFor(()=>expect(b.current.doc.title).toBe('Harbour'));
  expect(b.current.doc.view).toEqual({episode:1,scene:0,tab:'cast'});
  await settle();
  const quiet = [a.current.doc,b.current.doc];
  await settle();
  expect(a.current.doc).toBe(quiet[0]);
  expect(b.current.doc).toBe(quiet[1]);
  act(()=>b.current.edit.undo());
  await waitFor(()=>expect(a.current.doc.title).toBe('Glass Bay'));
});

it('adds a finished take to a scene that another tab changed in the meantime', async()=>{
  const a = tab('render'), b = tab('render');
  await waitFor(()=>expect(a.current.canOpen && b.current.canOpen).toBe(true));
  await settle();
  const started = a.current.doc, ep = started.episodes[0]!, scene = ep.scenes[0]!;
  act(()=>b.current.edit.change(now=>({...now,title:'Changed while rendering'})));
  await waitFor(()=>expect(a.current.doc.title).toBe('Changed while rendering'));
  const take = {id:'take',key:signature(started,scene),file:new Blob(['film'])};
  act(()=>a.current.edit.change(now=>addTake(now,ep,scene,take)));
  await waitFor(()=>expect(b.current.doc.episodes[0]!.scenes[0]!.takes).toHaveLength(1));
  const saved = await projectDraft<Series>('render',a.current.active).load();
  expect(saved!.present).toMatchObject({title:'Changed while rendering'});
  expect(saved!.present.episodes[0]!.scenes[0]!.takes.map(t=>t.id)).toEqual(['take']);
});
