// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { parse } from '../../kit/router.ts';
import Motion from './index.tsx';
import {
  anchorPoints, blank, instruction, makeRole, markAt, position, problem, revise, sourceTime, travel, visible, windows,
  type Draft, type History, type Role,
} from './transfer-plan.ts';

afterEach(cleanup);
const clip = { name:'clip.mp4', blob:new Blob(['source'],{type:'video/mp4'}) };
const picture = { name:'actor.png', blob:new Blob(['portrait'],{type:'image/png'}) };
function tracked(): Role {
  return { ...makeRole(picture,0), name:'Courier', marks:[{time:.5,x:10,y:25}],
    path:[{time:.5,x:10,y:25,manual:true},{time:1,x:20,y:35},{time:1.1,x:20,y:35,lost:true},
      {time:1.3,x:50,y:75,cut:true},{time:2,x:80,y:80,cut:true}] };
}

it('splits on cuts and at model boundaries with no skipped source time, drift or leaked padding',()=>{
  const cuts = [1.313, 11.9, 11.9, 20.06];
  const shots = windows(44,cuts,false);
  expect(shots[0]?.start).toBe(0);
  expect(shots.at(-1)?.end).toBe(44);
  for (const t of cuts) expect(shots.some(s=>s.end===t)).toBe(true);
  for (const [i,s] of shots.entries()) {
    expect(s.frames % 4).toBe(1);
    expect(s.frames).toBeLessThanOrEqual(81);
    expect((s.frames-1)/s.fps).toBeGreaterThanOrEqual(s.end-s.start-.000001);
    expect(sourceTime(s,s.frames/s.fps)).toBeLessThan(s.end);
    if (i) expect(s.start).toBe(shots[i-1]!.end);
  }
  expect(windows(15,cuts,true)).toEqual([{start:0,end:15,frames:360,fps:24}]);
  expect(()=>windows(15.01,cuts,true)).toThrow(/15/);
});

it('keeps the source before entry, across occlusion and until a new manual mark, and never interpolates across a cut',()=>{
  const r=tracked();
  expect(anchorPoints(r).map(m=>m.time)).toEqual([0,.5]);
  expect(position(r,.4)).toBeUndefined();
  expect(position(r,.75)).toEqual({x:15,y:30});
  expect(position(r,1.2)).toBeUndefined();
  expect(position(r,1.85)).toMatchObject({x:50,y:75});
  r.marks=markAt(r.marks,{time:1.3,x:0,y:0,hide:true});
  expect(visible(r,{start:1.3,end:4,frames:45,fps:16})).toBe(false);
  r.marks=markAt(r.marks,{time:2.2,x:44,y:55,manual:true});
  expect(position(r,2.2)).toMatchObject({x:44,y:55});
});

it('binds each role, outfit, location and style to the intended input without dropping unsupported files',()=>{
  const r=tracked();
  const d: Draft={...blank('transfer'),clip,roles:[r],source:'fal'};
  expect(problem(d,4)).toBe('');
  expect(instruction(d,r)).toMatch(/@Video1.*Courier.*@Image1/);
  expect(instruction({...d,target:'outfit'},r)).toMatch(/clothing/);
  expect(instruction({...d,target:'object'},r)).toMatch(/object/);
  expect(instruction({...d,target:'place'},r)).toMatch(/location/);
  expect(instruction({...d,target:'style',look:'paint'})).toMatch(/gouache.*@Image1/);
  expect(problem({...d,target:'place',roles:[r,tracked()]},4)).toMatch(/one location/);
  expect(problem({...d,audio:'new'},4)).toMatch(/recording/);
  expect(problem({...d,mode:'animation',target:'style',source:'comfyui'},44)).toBe('');
  expect(problem({...d,source:'comfyui'},44)).toMatch(/30/);
  expect(instruction({...d,mode:'cast',clip:{...clip,example:true},prompt:'unused'},r)).not.toContain('unused');
});

it('can undo, redo and reuse rendered shots after changing just export size or soundtrack',()=>{
  const first:History = {now:{...blank('cast'),clip,roles:[tracked()]},undo:[],redo:[]};
  const second = revise(first,{scale:'1080',audio:'new',replacement:picture});
  expect(second.now.revision).toBe(first.now.revision);
  const third = revise(second,{prompt:'wave'});
  expect(third.now.revision).not.toBe(first.now.revision);
  expect(travel(third,'undo').now).toEqual(second.now);
  expect(travel(travel(third,'undo'),'redo').now).toEqual(third.now);
  expect(revise(travel(third,'undo'),{prompt:'turn'}).redo).toHaveLength(0);
});

it.each([['genjutsu','Transfer motion'],['genkai','Animate a clip'],['motion/cast','Cast an animation']])('opens %s directly and clears permission on a switch to paid uploads',async (route,title)=>{
  const {path,query} = parse(route);
  expect(path[0]).toBe('motion');
  render(<Motion path={path.slice(1)} query={query}/>);
  expect(screen.getByRole('heading',{name:title})).toBeDefined();
  expect(screen.getByText('Connect the local model')).toBeDefined();
  const check = screen.getByRole('checkbox') as HTMLInputElement;
  fireEvent.click(check);
  expect(check.checked).toBe(true);
  fireEvent.click(screen.getByText('Use my key'));
  await waitFor(()=>expect(screen.getByText('Set up my fal key')).toBeDefined());
  expect(check.checked).toBe(false);
});

it('saves a draft with original inputs, reopens the selected look and keeps undo history',async()=>{
  const {path,query} = parse('genkai');
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  URL.createObjectURL=vi.fn(()=>'blob:picture');
  URL.revokeObjectURL=vi.fn();
  const first = render(<Motion path={path.slice(1)} query={query}/>);
  fireEvent.click(screen.getByText('Paper layers'));
  fireEvent.click(screen.getByText('Add pictures'));
  const input = first.container.querySelector('input[type=file]')!;
  fireEvent.change(input,{target:{files:[new File(['art'],'art.png',{type:'image/png'})]}});
  fireEvent.click(screen.getByText('Save draft'));
  await screen.findByText('Reopen draft');
  first.unmount();
  render(<Motion path={path.slice(1)} query={query}/>);
  await screen.findByText('1. art.png');
  expect(screen.getByText('Paper layers').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText('Undo'));
  expect(screen.queryByText('1. art.png')).toBeNull();
  fireEvent.click(screen.getByText('Redo'));
  expect(screen.getByText('1. art.png')).toBeDefined();
});
