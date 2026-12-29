import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { begin, move, parseScript, replaceScene, selected, signature, status } from './script.ts';

it('imports plain paragraphs or Fountain episodes and shares cast references across voice tags', () => {
  const before = begin(false);
  const first = before.cast[0]!;
  first.name = 'Miranda';
  first.reference = {id:'portrait',blob:new Blob(['portrait']),name:'face.png'};
  const result = parseScript('# A\n\nEXT. STREET - DAWN\n\nMIRA (V.O.)\nHello.\n\n# B\n\nINT. TRAIN - DAY\n\nMIRA\nRight here.',before.cast);
  expect(result.episodes.map(ep=>ep.scenes[0]!.lines[0]!.role)).toEqual([first.id,first.id]);
  expect(result.cast[0]!.reference?.blob).toBe(first.reference.blob);
  expect(parseScript('A light glows.\n\nThe door opens.').episodes[0]!.scenes.map(s=>s.action)).toEqual(['A light glows.','The door opens.']);
  expect(()=>parseScript('  ')).toThrow(/Enter a script/);
  expect(()=>parseScript('Title: Alone')).toThrow(/scene/);
});

it('keeps complete takes through retry, edits and episode reorders, and invalidates only changed inputs', async () => {
  const show = begin(false);
  const ep = show.episodes[0]!;
  const [first,second] = ep.scenes;
  first!.takes.push({ id:'take1',file:new Blob(['one']),key:signature(show,first!) });
  second!.takes.push({ id:'take2',file:new Blob(['two']),key:signature(show,second!) });
  const next = replaceScene(show,ep,second!,{error:'test error'});
  expect(status(next,next.episodes[0]!.scenes[1]!)).toBe('Failed');
  expect(status(next,next.episodes[0]!.scenes[0]!)).toBe('Ready');
  show.cast[0]!.name = 'MINA';
  expect(status(show,first!)).toBe('Changed');
  expect(status(show,second!)).toBe('Ready');
  const {projectDraft} = await import('./workspace.tsx');
  await projectDraft<typeof show>('demo','one').save({past:[],present:{...show,episodes:move(show.episodes,0,1)},future:[]});
  const restored = (await projectDraft<typeof show>('demo','one').load())!.present;
  const scene = restored.episodes[1]!.scenes[1]!;
  expect(await selected(restored,scene)!.file.text()).toBe('two');
});

it('reopens the selected scene, draft text and undo history with the original media', async()=>{
  const {openProjects,saveProject,listProjects}=await import('./workspace.tsx');
  const base=begin(false);
  const episode=base.episodes[1]!;
  const scene=episode.scenes[0]!;
  const media={id:'blue-boat',blob:new Blob(['blue picture']),name:'boat'};
  const selectedScene=replaceScene(base,episode,scene,{backdrop:media,recording:media});
  const present={...selectedScene,title:'Harbour',draft:'An unfinished script',view:{episode:1,scene:0,tab:'scene' as const}};
  await saveProject('test','one',{present,past:[base],future:[]});
  await saveProject('test','two',{present:{...base,title:'River'},past:[],future:[]});
  expect((await listProjects('test')).map(show=>show.title)).toEqual(['Harbour','River']);
  expect((await openProjects('test')).active).toBe('two');
  const {history}=await openProjects<typeof base>('test','one');
  expect(history!.present.view).toEqual(present.view);
  expect(history!.present.draft).toBe(present.draft);
  expect(history!.past[0]!.title).toBe(base.title);
  expect(await history!.present.episodes[1]!.scenes[0]!.backdrop!.blob.text()).toBe('blue picture');
  expect(signature(base,scene)).not.toBe(signature(base,{...scene,backdrop:media}));
  expect(signature(base,scene)).toBe(signature(base,{...scene,recording:media}));
  expect(signature(base,{...scene,prop:{...media,x:10,y:20,size:30}}))
    .not.toBe(signature(base,{...scene,prop:{...media,x:11,y:20,size:30}}));
});
