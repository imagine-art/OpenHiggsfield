import {expect,it} from 'vitest';
import {frameLuma,openingTimes,sampleFrame,summarize} from './opening.ts';

it('samples through three seconds without seeking beyond a short clip',()=>{
  expect(openingTimes(.01)).toEqual([0]);
  expect(openingTimes(1)).toEqual([0,.25,.5,.75,.97]);
  expect(openingTimes(10)).toHaveLength(13);
  expect(openingTimes(10).at(-1)).toBe(3);
  expect(()=>openingTimes(0)).toThrow();
  expect(()=>openingTimes(Infinity)).toThrow();
  expect(()=>openingTimes(NaN)).toThrow();
});

it('measures contrast and detects the first large change without inventing a view count',()=>{
  const dark=frameLuma(Uint8Array.of(0,0,0,255,0,0,0,255));
  const split=frameLuma(Uint8Array.of(255,255,255,255,0,0,0,255));
  const a=sampleFrame(0,dark);
  const b=sampleFrame(.25,dark,dark);
  const c=sampleFrame(.5,split,dark);
  expect(a.contrast).toBe(0);
  expect(c.contrast).toBeCloseTo(.5);
  expect(c.brightness).toBeCloseTo(.5);
  expect(c.change).toBeCloseTo(.5);
  expect(summarize([a,b]).firstMotion).toBeNull();
  expect(summarize([a,b,c])).toEqual({firstMotion:.5,largestChange:c});
  expect(()=>sampleFrame(1,dark,new Float32Array(5))).toThrow();
  expect(()=>summarize([])).toThrow();
});
