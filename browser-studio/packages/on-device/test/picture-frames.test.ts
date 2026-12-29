import { afterEach, expect, it, vi } from 'vitest';
import { checkClip, enlargedSize } from '../src/frames.ts';
import { runJob } from '../src/vendor/massless/image-ai.js';

afterEach(() => vi.unstubAllGlobals());

it('checks the selected scale against the real tiler and video limits before allocating', () => {
  expect(enlargedSize({width:2048,height:2048},2)).toEqual({width:4096,height:4096});
  expect(enlargedSize({width:1536,height:1536},4)).toEqual({width:6144,height:6144});
  expect(() => enlargedSize({width:2049,height:1},2)).toThrow(/2048/);
  expect(() => enlargedSize({width:1537,height:1},4)).toThrow(/1536/);
  expect(enlargedSize({width:540,height:960},4,true)).toEqual({width:2160,height:3840});
  expect(() => enlargedSize({width:540,height:961},4,true)).toThrow(/3840/);
  expect(() => enlargedSize({width:1081,height:1081},2,true)).toThrow(/2160/);
  const clip = {width:640,height:360,fps:60,frames:3600,audio:true,seconds:60};
  expect(() => checkClip(clip)).not.toThrow();
  expect(() => checkClip({...clip, seconds:60.1})).toThrow(/60 seconds/);
  expect(() => checkClip({...clip, fps:120})).toThrow(/60 frames/);
});

it('cancelling a queued job leaves the worker live, cancelling an active job restarts for the next caller', async () => {
  const posted: number[] = [], stopped = vi.fn();
  vi.stubGlobal('Worker', class {
    terminate = stopped;
    postMessage({id}: {id:number}) { posted.push(id); }
  });
  const controls = [new AbortController(),new AbortController(),new AbortController()];
  const calls = controls.map(({signal}) => runJob('depth', {}, {signal}));
  expect(posted).toHaveLength(1);
  controls[1]!.abort();
  await expect(calls[1]).rejects.toMatchObject({name:'AbortError'});
  expect(stopped).not.toHaveBeenCalled();
  controls[0]!.abort();
  await expect(calls[0]).rejects.toMatchObject({name:'AbortError'});
  expect(stopped).toHaveBeenCalledOnce();
  expect(posted).toHaveLength(2);
  controls[2]!.abort();
  await expect(calls[2]).rejects.toMatchObject({name:'AbortError'});
});
