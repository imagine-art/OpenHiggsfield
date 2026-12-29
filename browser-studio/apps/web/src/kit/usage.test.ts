// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {creations,sources} from '@openhiggsfield/studio-core';
import {dub,providerById} from '@openhiggsfield/providers';
import type {GenerateRequest} from '@openhiggsfield/contracts';
import {contextOf,run,runBatch} from './studio.ts';
import {modelKey,preview,setLimit,setRate,usage} from './usage.ts';

const input:GenerateRequest = {
  model:{provider:'fal',id:'review',name:'Offline model',maker:'Fixture',output:'image',about:'',promptKey:'prompt',promptRequired:true,slots:{},extras:[]},
  prompt:'A low tide map',seed:3,
};
const source={key:'',url:'',on:true,remember:false};
beforeEach(()=>{
  usage.set({sent:0,limit:null,rates:{}});
  sources.set({fal:source,openrouter:source});
  creations.items.set([]);
  vi.spyOn(window,'confirm').mockReturnValue(false);
  vi.spyOn(window,'alert').mockImplementation(()=>{});
  vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('Network blocked'));
});
afterEach(()=>{
  expect(fetch).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  sources.set({});
});

it('reviews a single batch with quantity, selected model, rate, settings and no saved prompt',async ()=>{
  const provider=providerById('fal')!;
  const send=vi.spyOn(provider,'generate').mockRejectedValue(new Error('Offline fixture'));
  const key=modelKey('fal','review');
  expect(setRate(key,'0.015')).toBe(true);
  expect(setLimit(2)).toBe(true);
  expect(runBatch(input,'review',2)).toHaveLength(0);
  expect(window.confirm).toHaveBeenCalledTimes(1);
  const words=vi.mocked(window.confirm).mock.calls[0]![0] as string;
  for (const part of ['2 requests','Offline model','review','$0.03','seed 3 to 4',input.prompt]) expect(words).toContain(part);
  expect(usage.get().sent).toBe(0);
  expect(send).not.toHaveBeenCalled();
  vi.mocked(window.confirm).mockReturnValueOnce(true);
  const jobs=await Promise.all(runBatch(input,'review',2));
  expect(jobs.map(c=>c.status)).toEqual(['failed','failed']);
  expect(send.mock.calls.map(([request])=>request.seed)).toEqual([3,4]);
  expect(window.confirm).toHaveBeenCalledTimes(2);
  expect(usage.get().sent).toBe(2);
  expect(run(input,'review')).toBeUndefined();
  expect(window.alert).toHaveBeenCalledOnce();
  expect(sessionStorage.getItem('openhiggsfield.provider-usage.v1')).not.toContain(input.prompt);
});
it('fails closed for changed sources, aborted jobs, invalid prompts and oversized batches',()=>{
  const send=vi.spyOn(providerById('fal')!,'generate').mockRejectedValue(new Error('Offline'));
  expect(runBatch(input,'review',65)).toHaveLength(0);
  expect(run(input,'review',{signal:AbortSignal.abort()})).toBeUndefined();
  expect(run({...input,prompt:''},'review')).toBeUndefined();
  expect(window.confirm).not.toHaveBeenCalled();
  vi.mocked(window.confirm).mockImplementation(()=>{sources.set({fal:{...source}});return true});
  expect(run(input,'review')).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});
it('applies review to text, refuses invalid dubbing and never guesses a missing rate',async ()=>{
  const context=contextOf('openrouter');
  await expect(providerById('openrouter')!.chat!([{role:'user',content:'Draft a scene'}],[],'review',context)).rejects.toThrow('Cancelled');
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Draft a scene'));
  await expect(dub(contextOf('elevenlabs'),new Blob(),'en')).rejects.toThrow('Connect');
  expect(setLimit(-1)).toBe(false);
  for(const rate of ['-1','0','0.0000001','abc','Infinity']) expect(setRate('no',rate)).toBe(false);
  expect(preview('no',1)).toContain('No price supplied');
});
