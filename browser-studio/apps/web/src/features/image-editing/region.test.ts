// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { providerById } from '@openhiggsfield/providers';
import { sources } from '@openhiggsfield/studio-core';
import { previewImageEdit } from '../../kit/studio.ts';
import { adjust, fitSelection, initial, validateArea, validateDimensions } from './region.ts';
afterEach(() => { sources.set({}); vi.restoreAllMocks(); });
it('centers wide and tall masks in the same 512 square without a center crop', () => {
  expect(fitSelection(1120,630)).toEqual({x:0,y:112,w:512,h:288});
  expect(fitSelection(120,720)).toEqual({x:213,y:0,w:85,h:512});
  expect(fitSelection(600,600)).toEqual({x:0,y:0,w:512,h:512});
});
it('adjusts colour and exposure without changing opacity', () => {
  const pixel = new Uint8ClampedArray([255, 0, 0, 77]);
  adjust(pixel, { ...initial, saturation: 0 });
  expect([...pixel]).toEqual([54, 54, 54, 77]);
  adjust(pixel, { ...initial, brightness: 200 });
  expect([...pixel]).toEqual([108, 108, 108, 77]);
});
it('clamps dark and bright values without wrapping', () => {
  const pixel = new Uint8ClampedArray([0, 128, 255, 255]);
  adjust(pixel, { ...initial, contrast: 200 });
  expect([...pixel]).toEqual([0, 128, 255, 255]);
});
it('keeps alpha and unselected pixels intact through the full, partial and empty mask', () => {
  const pixels = new Uint8ClampedArray([0,80,160,65, 40,80,100,128, 50,70,90,255]);
  const mask = new Uint8ClampedArray([255,255,255,255, 255,255,255,128, 255,255,255,0]);
  adjust(pixels, { ...initial, brightness: 200 }, mask);
  expect([...pixels]).toEqual([0,160,255,65, 60,120,150,128, 50,70,90,255]);
  expect(() => adjust(pixels, initial, mask.slice(4))).toThrow(/selection/);
});
it('rejects unsupported canvas sizes before allocating any full-size scratch layers', () => {
  expect(() => validateDimensions(6000,4000)).not.toThrow();
  for (const [w,h] of [[6001,4000],[1,20000],[0,0],[NaN,10],[-1,10]] as const) {
    expect(() => validateDimensions(w,h)).toThrow(/24 megapixels/);
  }
});
it('detects cleared selections and rejects full-frame removal', () => {
  expect(() => validateArea(new Uint8ClampedArray([255, 255, 255, 0]), false)).toThrow(/Select an area/);
  const full = new Uint8ClampedArray([0, 0, 0, 255]);
  expect(() => validateArea(full, true)).toThrow(/texture/);
  expect(() => validateArea(full, false)).not.toThrow();
});
it('keeps image proposals local until ComfyUI is connected', async () => {
  const spy = vi.spyOn(providerById('comfyui')!, 'generate');
  await expect(previewImageEdit(new Blob(), new Blob(), 'light', new AbortController().signal, vi.fn())).rejects.toThrow(/Connect/);
  expect(spy).not.toHaveBeenCalled();
});
it('sends the image and guide in order to the local two-image edit graph', async () => {
  const original = new Blob(['original']), guide = new Blob(['mask']), result = new Blob(['revision']);
  sources.set({ comfyui: { on: true, key: '', url: 'http://localhost:8188', remember: false } });
  const spy = vi.spyOn(providerById('comfyui')!, 'generate').mockResolvedValue([{ kind: 'image', blob: result }]);
  expect(await previewImageEdit(original, guide, 'wet stone', new AbortController().signal, vi.fn())).toBe(result);
  expect(spy.mock.calls[0]![0].model.id).toBe('edit');
  expect(spy.mock.calls[0]![0].references?.map(m => m.blob)).toEqual([original, guide]);
  expect(spy.mock.calls[0]![0].prompt).toContain('wet stone');
});
it('offers a connected edit only for models which take both picture and guide', async ()=>{
  const { acceptsGuide } = await import('./connected.ts');
  const { modelsOf } = await import('../../kit/studio.ts');
  const edit = modelsOf('image').find(acceptsGuide)!;
  expect(edit).toBeDefined();
  expect(acceptsGuide({...edit,slots:{references:{...edit.slots.references!,max:1}}})).toBe(false);
  expect(acceptsGuide({...edit,partial:true})).toBe(false);
  expect(acceptsGuide({...edit,provider:'comfyui'})).toBe(false);
});
