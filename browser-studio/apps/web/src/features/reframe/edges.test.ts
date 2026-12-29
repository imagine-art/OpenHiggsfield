import { expect, it } from 'vitest';
import { bounds, guideSettings } from './edges.ts';

const centered = {mode:'fit',zoom:100,x:50,y:50} as const;
const landscape = {width:1920,height:1080};
const portrait = {width:1080,height:1920};
it('preserves edge subjects and accepts off-center layouts in the guide', () => {
  const box = bounds(landscape,portrait,centered);
  expect(box).toEqual({left:0,top:656,width:1080,height:608});
  expect(bounds(portrait,landscape,{...centered,x:0}).left).toBe(0);
  const right = bounds(portrait,landscape,{...centered,x:100});
  expect(right.left+right.width).toBe(1920);
  expect(()=>bounds(landscape,landscape,centered)).toThrow(/empty space/);
  expect(()=>bounds(landscape,portrait,{...centered,mode:'blur'})).toThrow(/Fit/);
});
it('fits Wan guide lengths and dimensions without silently truncating the clip', () => {
  expect(guideSettings(5,9/16)).toEqual({width:288,height:512,frames:81});
  expect(guideSettings(2.4,16/9)).toEqual({width:512,height:288,frames:41});
  expect(()=>guideSettings(5.2,1)).toThrow(/Trim/);
});
