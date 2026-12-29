import { afterEach, expect, it, vi } from 'vitest';
import { deviceModels, editSelection, installModel, isTurbo, providerById, turbo, type Device } from '../src/index.ts';

const recommendation = {
  id: 'z-image', name: turbo, license: 'Apache-2.0', gb: 12.2,
  url: 'https://huggingface.co/Comfy-Org/z_image_turbo', installed: true
};
const status: Device = {
  memoryGB: 24, vramGB: 24, gpu: 'Apple Silicon', diskGB: 78, comfy: true,
  installing: false, progress: 0, models: ['test.ckpt', turbo], recommendation, reason: ''
};
afterEach(() => vi.unstubAllGlobals());

it('only treats the exact permissive package as a suggested automatic installation', async () => {
  expect(isTurbo(recommendation)).toBe(true);
  expect(isTurbo({ ...recommendation, license: 'OpenRAIL' })).toBe(false);
  expect(isTurbo({ ...recommendation, name: 'other' })).toBe(false);
  const send = vi.fn(async () => Response.json({ installing: true }));
  vi.stubGlobal('fetch', send);
  expect(() => installModel('test', 'sdxl')).toThrow('manually');
  expect(send).not.toHaveBeenCalled();
  await installModel('test', 'z-image', 'http://127.0.0.1:43567');
  expect(send).toHaveBeenCalledExactlyOnceWith('http://127.0.0.1:43567/install', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ id: 'z-image' })
  }));
  await installModel('test', 'sdxl', 'http://127.0.0.1:43567', 'manual');
  expect(send).toHaveBeenLastCalledWith('http://127.0.0.1:43567/install', expect.objectContaining({
    body: JSON.stringify({ id: 'sdxl', acceptLicense: true, manual: true })
  }));
});

it('requests the exact installed name, modest dimensions and one optional reference through the paired adapter', async () => {
  const [model] = deviceModels(status);
  expect(model?.id).toBe('Z-Image Turbo');
  const fetch = vi.fn(async () => Response.json({ image: 'data:image/png;base64,AQ==' }));
  const context = { url: 'http://127.0.0.1:43567', key: 'test', fetch };
  const adapter = providerById('device')!;
  await adapter.generate({ model: model!, prompt: 'Sunlit snow', seed: 7, aspect: '1:1' }, context);
  expect(fetch).toHaveBeenCalledWith(context.url + '/generate', expect.objectContaining({
    body: JSON.stringify({ provider: 'comfyui', model: 'Z-Image Turbo', prompt: 'Sunlit snow', seed: 7, width: 512, height: 512 })
  }));
  await adapter.generate({ model: model!, prompt: 'Snow', aspect: '9:16', references: [
    { blob: new Blob([Uint8Array.of(1)], { type: 'image/png' }) }
  ] }, context);
  expect(fetch).toHaveBeenLastCalledWith(context.url + '/generate', expect.objectContaining({
    body: JSON.stringify({ provider: 'comfyui', model: 'Z-Image Turbo', prompt: 'Snow', width: 288, height: 512, image: 'data:image/png;base64,AQ==' })
  }));
});

const clip = {
  model: 'wan-t2v', name: 'Wan 2.1 VACE 1.3B', license: 'Apache-2.0', installed: true, ready: true, canInstall: false, gb: 11
};
const video = deviceModels({ ...status, models: [], video: clip })[0]!;
it('preserves the verified compact name and rejects inconsistent video packs', () => {
  const compact = { ...clip, variant: 'compact' as const, name: clip.name + ' · Compact', gb: 4.5 };
  expect(deviceModels({ ...status, models: [], video: compact })[0]?.name).toBe(compact.name);
  for (const patch of [{ variant: 'standard' as const }, { name: clip.name }, { license: 'Restricted' }]) {
    expect(deviceModels({ ...status, models: [], video: { ...compact, ...patch } })).toEqual([]);
  }
});
const adapter = providerById('device')!;
const mp4 = 'data:video/mp4;base64,' + btoa('\x00\x00\x00\x10ftypisom');
const sendClip = { model: video, prompt: 'A blue kite drifting over a field', duration: '4', aspect: '9:16', seed: 42 };
const address = 'http://127.0.0.1:43567';
const smallPack = { ...clip, name: clip.name + ' · Compact', variant: 'compact' as const, gb: 4.5 };
const firstFrame = deviceModels({ ...status, models: [], video: {
  ...smallPack, supportsReference: true, referenceMode: 'first-frame'
} })[0]!;
const frame = { blob: new Blob([Uint8Array.of(3)], { type: 'image/png' }) };

it('distinguishes a standard appearance guide from a compact first frame', () => {
  const standard = deviceModels({ ...status, models: [], video: {
    ...clip, variant: 'standard', supportsReference: true, referenceMode: 'guide'
  } })[0]!;
  expect(standard.slots).toEqual(video.slots);
  expect(standard.slots.references?.max).toBe(1);
  expect(standard.slots.start).toBeUndefined();
  expect(firstFrame.slots.references).toBeUndefined();
  expect(firstFrame.slots.start).toEqual({ key: 'images', accept: 'image', list: true, required: false, max: 1 });
  expect(firstFrame.about).toContain('first frame');
});

it('keeps text generation available but rejects pictures before upload when first-frame support is absent', async () => {
  const send = vi.fn();
  const context = { key: 'test', url: address, fetch: send, pause: 0 };
  const reports = [
    { ...smallPack, supportsReference: false, referenceMode: 'none' },
    smallPack,
    { ...smallPack, supportsReference: true },
    { ...smallPack, supportsReference: false, referenceMode: 'first-frame' },
    { ...clip, supportsReference: false, referenceMode: 'none' }
  ] as const;
  const models = reports.map(video => deviceModels({ ...status, models: [], video })[0]!);
  for (const model of models) {
    expect(model.slots).toEqual({});
    expect(model.about).toContain('Text only');
    await expect(adapter.generate({ ...sendClip, model, start: frame }, context)).rejects.toThrow('start image');
    await expect(adapter.generate({ ...sendClip, model, references: [frame] }, context)).rejects.toThrow('reference images');
  }
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(Response.json({ id: 'text_clip' }))
    .mockResolvedValueOnce(Response.json({ state: 'completed', video: mp4 }));
  await adapter.generate({ ...sendClip, model: models[0]! }, context);
  expect(JSON.parse(send.mock.calls[0]![1].body)).not.toHaveProperty('images');
});

it('submits a single compact first frame and rejects competing or unsupported attachments without dropping them', async () => {
  const send = vi.fn();
  const context = { key: 'test', url: address, fetch: send, pause: 0 };
  const request = { ...sendClip, model: firstFrame, start: frame };
  for (const extra of [{ references: [frame] }, { end: frame }, { video: frame }, { audio: frame }]) {
    await expect(adapter.generate({ ...request, ...extra }, context)).rejects.toThrow();
  }
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(Response.json({ id: 'first_clip' }))
    .mockResolvedValueOnce(Response.json({ state: 'completed', video: mp4 }));
  await adapter.generate(request, context);
  expect(JSON.parse(send.mock.calls[0]![1].body)).toEqual({
    action: 'submit', model: clip.model, ratio: '9:16', seconds: 4, seed: 42,
    prompt: sendClip.prompt, images: ['data:image/png;base64,Aw==']
  });
  expect(send).toHaveBeenCalledTimes(2);
});

it('sends a masked Z-Image request only to the paired launcher with its chosen strength', async () => {
  const send = vi.fn(async () => Response.json({image:'data:image/png;base64,Aw=='}));
  const context={key:'test',url:address,fetch:send};
  const image=new Blob([Uint8Array.of(1)],{type:'image/png'});
  const mask=new Blob([Uint8Array.of(2)],{type:'image/png'});
  await expect(editSelection(context,image,new Blob(),'a ceramic pot',.5)).rejects.toThrow('smaller image');
  await expect(editSelection(context,image,mask,'',.5)).rejects.toThrow('Describe');
  await expect(editSelection(context,image,mask,'a pot',1.1)).rejects.toThrow('strength');
  const abort=new AbortController();
  abort.abort();
  await expect(editSelection({...context,signal:abort.signal},image,mask,'a pot',.75)).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  const result=await editSelection(context,image,mask,'a ceramic pot',.55);
  expect(result.size).toBe(1);
  expect(send).toHaveBeenCalledExactlyOnceWith(address+'/generate',expect.objectContaining({
    method:'POST', credentials:'omit',redirect:'error',
    body:JSON.stringify({provider:'comfyui',model:'Z-Image Turbo',prompt:'a ceramic pot',width:512,height:512,
      image:'data:image/png;base64,AQ==',mask:'data:image/png;base64,Ag==',strength:.55})
  }));
});
it('inspects installed video without starting a job and requires separate install approval', async () => {
  const send = vi.fn(async (path: string, request?: RequestInit) => {
    if (path.endsWith('/status')) return Response.json(status);
    return Response.json(JSON.parse(String(request?.body)).action === 'inspect' ? clip : { installing: true });
  });
  vi.stubGlobal('fetch', send);
  const { inspectDevice } = await import('../src/index.ts');
  const result = await inspectDevice('test', address, undefined, true);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenLastCalledWith(address + '/local-video', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ action:'inspect', model: 'wan-t2v' }), redirect: 'error', credentials: 'omit'
  }));
  expect(deviceModels(result).at(-1)?.id).toBe('wan-t2v');
  for (const patch of [{ ready: false }, { installed: false }, { name: 'Other' }, { license: 'Restricted' }])
    expect(deviceModels({ ...result, video: { ...clip, ...patch } }).some(m => m.output === 'video')).toBe(false);
  await installModel('test', clip.model, address);
  expect(send).toHaveBeenLastCalledWith(address + '/local-video', expect.objectContaining({
    body: JSON.stringify({ action:'install', model:'wan-t2v' })
  }));
});

it('submits a loose reference once, polls, resumes without resubmission and returns the MP4', async () => {
  const send = vi.fn()
    .mockResolvedValueOnce(Response.json({ id:'clip_12' }))
    .mockResolvedValueOnce(Response.json({ state:'pending' }))
    .mockResolvedValueOnce(Response.json({ state:'completed', video: mp4 }))
    .mockResolvedValueOnce(Response.json({ state:'completed', video: mp4 }));
  const context = { url:address, key:'test', fetch:send, pause:0, onAccepted:vi.fn() };
  const [result] = await adapter.generate({ ...sendClip, references:[{ blob: new Blob([Uint8Array.of(1)], { type:'image/webp' }) }] }, context);
  expect(context.onAccepted).toHaveBeenCalledWith({ id:'clip_12', model:'wan-t2v' });
  expect(result?.blob.type).toBe('video/mp4');
  expect(JSON.parse(send.mock.calls[0]![1].body)).toEqual({
    action:'submit', model:'wan-t2v', prompt:sendClip.prompt, ratio:'9:16', seconds:4, seed:42, images:['data:image/webp;base64,AQ==']
  });
  await adapter.resume!({ id:'clip_12', model:'wan-t2v' }, context);
  expect(send).toHaveBeenCalledTimes(4);
  for (const [, options] of send.mock.calls.slice(1)) expect(JSON.parse(options.body)).toEqual({
    action:'status', model:'wan-t2v', id:'clip_12'
  });
});

it('stops the accepted clip by ID only, including during a slow submit', async () => {
  const abort = new AbortController();
  const send = vi.fn(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    if (body.action === 'submit') { abort.abort(); return Response.json({ id:'queued_7' }); }
    return Response.json({ state:'cancelled' });
  });
  await expect(adapter.generate(sendClip, { url:address, key:'test', signal:abort.signal, fetch:send as typeof fetch })).rejects.toThrow('Stopped');
  expect(send).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(send.mock.calls[1]![1]!.body))).toEqual({ action:'cancel', model:'wan-t2v', id:'queued_7' });
  expect(send.mock.calls[1]![1]!.signal?.aborted).toBe(false);
});

it('rejects unsupported shapes, seeds, references and ranges before upload and reports terminal failures', async () => {
  const send = vi.fn();
  const ctx = { key:'test', url:address, fetch:send, pause:0 };
  const png = { blob: new Blob(['fixture'], { type:'image/png' }) };
  for (const patch of [
    { prompt:'   ' }, { prompt:'a'.repeat(2001) }, { aspect:'3:4' }, { duration:'6' }, { seed:2**31 },
    { references:[png,png] }, { references:[{ blob:new Blob(['a'], { type:'image/gif' }) }] },
    { references:[{ blob:new Blob([new Uint8Array(4 * 2 ** 20 + 1)], { type:'image/png' }) }] }
  ]) await expect(adapter.generate({ ...sendClip, ...patch }, ctx)).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(Response.json({ state:'failed', reason:'Use a shorter clip.' }));
  await expect(adapter.resume!({ id:'queued', model:'wan-t2v' }, ctx)).rejects.toThrow('Use a shorter clip.');
  expect(send).toHaveBeenCalledTimes(1);
});

it('opts into native full resolution only for an explicit Full request on Z-Image Turbo', async ()=>{
  const [model, manual]=deviceModels(status);
  expect(model?.resolution?.initial).toBe('draft');
  expect(manual?.resolution).toBeUndefined();
  const send=vi.fn(async()=>Response.json({image:'data:image/png;base64,AQ=='}));
  const context={key:'test',url:address,fetch:send};
  await expect(adapter.generate({model:model!,prompt:'test',resolution:'other'},context)).rejects.toThrow('quality');
  expect(send).not.toHaveBeenCalled();
  for(const [aspect,width,height] of [['1:1',768,768],['4:3',1024,768],['3:4',768,1024],['16:9',1024,576],['9:16',576,1024]] as const) {
    await adapter.generate({model:model!,prompt:'Wide studio',seed:137,aspect,resolution:'full'},context);
    expect(send).toHaveBeenLastCalledWith(address+'/generate',expect.objectContaining({
      body:JSON.stringify({provider:'comfyui',model:'Z-Image Turbo',prompt:'Wide studio',seed:137,width,height,quality:'full'})
    }));
  }
  await adapter.generate({model:model!,prompt:'Small studio',aspect:'4:3',resolution:'draft'},context);
  expect(send).toHaveBeenLastCalledWith(address+'/generate',expect.objectContaining({
    body:JSON.stringify({provider:'comfyui',model:'Z-Image Turbo',prompt:'Small studio',width:512,height:384})
  }));
});
