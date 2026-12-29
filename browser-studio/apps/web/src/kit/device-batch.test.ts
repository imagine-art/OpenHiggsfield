// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GenerateRequest } from '@openhiggsfield/contracts';
import { providerById, turbo } from '@openhiggsfield/providers';
import { creations, isRunning, sources, stop } from '@openhiggsfield/studio-core';
import { run, runBatch } from './studio.ts';

const provider=providerById('device')!;
const request:GenerateRequest={
  model:{provider:'device',id:turbo,name:turbo,maker:'ComfyUI',output:'image',about:'',promptKey:'prompt',promptRequired:true,slots:{},extras:[]},
  prompt:'A daylight study', seed:138,
};
const output=[{ kind:'image' as const, blob:new Blob(['test image'], {type:'image/png'}) }];
beforeEach(()=>{
  sources.set({device:{key:'',url:'http://127.0.0.1:8789',on:true,remember:false}});
  creations.items.set([]);
  vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('No network'));
});
afterEach(()=>{
  expect(fetch).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  sources.set({});
});

it('serializes paired images across batches and continues after a failed item', async ()=>{
  let busy=false;
  const send=vi.spyOn(provider,'generate').mockImplementation(async input=>{
    if (busy) throw Error('Busy');
    busy=true;
    try {
      await new Promise(resolve=>setTimeout(resolve,10));
      if(input.seed===139)throw Error('Rejected seed');
      return output;
    } finally { busy=false }
  });
  const batch=runBatch(request,'image',3);
  const single=run({...request,seed:141},'image')!;
  const jobs=await Promise.all([...batch,single]);
  expect(send.mock.calls.map(([input])=>input.seed)).toEqual([138,139,140,141]);
  expect(jobs.map(j=>j.status)).toEqual(['done','failed','done','done']);
  expect(jobs[1]?.error).toBe('Rejected seed');
});

it('stops an unsubmitted seed immediately without releasing the running image',async ()=>{
  const gate=Promise.withResolvers<void>();
  const send=vi.spyOn(provider,'generate').mockImplementation(async ()=>{
    await gate.promise;
    return output;
  });
  const jobs=runBatch(request,'image',3);
  try {
    await vi.waitFor(()=>expect(send).toHaveBeenCalledOnce());
    const middle=creations.items.get().find(c=>c.seed===139)!;
    expect(isRunning(middle.id)).toBe(true);
    stop(middle.id);
    expect((await jobs[1])?.status).toBe('failed');
    await new Promise(resolve=>setTimeout(resolve,12));
    expect(send).toHaveBeenCalledOnce();
  } finally { gate.resolve() }
  expect((await Promise.all(jobs)).map(j=>j.status)).toEqual(['done','failed','done']);
  expect(send.mock.calls.map(([input])=>input.seed)).toEqual([138,140]);
});

it('keeps pending work off a disconnected runner and ignores pre-cancelled jobs',async ()=>{
  const send=vi.spyOn(provider,'generate').mockImplementation(async ()=>{
    sources.set({});
    return output;
  });
  expect(run(request,'image',{signal:AbortSignal.abort()})).toBeUndefined();
  const jobs=await Promise.all(runBatch(request,'image',2));
  expect(send).toHaveBeenCalledOnce();
  expect(jobs.map(j=>j.status)).toEqual(['done','failed']);
  expect(jobs[1]?.error).toContain('local connection changed');
});
