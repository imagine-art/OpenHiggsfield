// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cutOut, eraseArea } from '@openhiggsfield/on-device';
import { extract, frame, layer } from './stack.ts';
import type { Mark } from '@openhiggsfield/studio-core';

vi.mock('@openhiggsfield/on-device', () => ({ cutOut: vi.fn(), eraseArea: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

const box: Mark = { tool: 'box', points: [{ x: 0.25, y: 0 }, { x: 0.75, y: 1 }], size: 10, colour: '#ffffff' };
function setup(empty = false) {
  const source = document.createElement('canvas'); source.width = 4; source.height = 2;
  const base = layer(source, 'Base', 2, 1);
  const contexts: CanvasRenderingContext2D[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const g = {
      canvas: this, save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), fillRect: vi.fn(), drawImage: vi.fn(),
      getImageData: () => {
        const data = new Uint8ClampedArray(32);
        if (g.globalCompositeOperation !== 'source-in') { data[7] = 255; data[27] = 255; }
        else if (!empty) data[23] = 255;
        return { data };
      },
      globalCompositeOperation: 'source-over',
    } as unknown as CanvasRenderingContext2D;
    contexts.push(g); return g;
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback) {
    callback(new Blob(['image'], { type: 'image/png' }));
  });
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 2, height: 2, close: vi.fn() })));
  vi.mocked(cutOut).mockResolvedValue(new Blob()); vi.mocked(eraseArea).mockResolvedValue(new Blob());
  return { contexts, base };
}
it('cuts only the selected crop, uses the clipped matte as the erase mask and preserves the base', async () => {
  const { contexts, base } = setup(); const tell = vi.fn();
  const { object, background } = await extract(base, [box], 'lift', 'any', tell);
  expect(contexts[1]!.drawImage).toHaveBeenCalledWith(base.image, 1, 0, 2, 2, 0, 0, 2, 2);
  expect(cutOut).toHaveBeenCalledWith(expect.any(Blob), { fine: true, onProgress: tell });
  expect(contexts[0]!.globalCompositeOperation).toBe('source-in');
  expect(eraseArea).toHaveBeenCalledWith(expect.any(Blob), contexts[0]!.canvas, tell, 'detail');
  expect(frame(object!)).toEqual({ x: 1, y: 1, width: 1, height: 1 });
  expect(background.image).not.toBe(base.image); expect(frame(background)).toEqual(frame(base));
});
it('leaves the picture alone when the model finds no subject', async () => {
  const { base } = setup(true);
  await expect(extract(base, [box], 'lift', 'person', vi.fn())).rejects.toThrow(/No object/);
  expect(eraseArea).not.toHaveBeenCalled();
});
it('uses the existing texture fill for exact shapes without a model', async () => {
  const { base } = setup();
  await extract(base, [box], 'lift', 'exact', vi.fn());
  expect(cutOut).not.toHaveBeenCalled(); expect(vi.mocked(eraseArea).mock.lastCall![3]).toBe('texture');
});
it('keeps the same object and mask when the high-resolution fill fails', async () => {
  const { base } = setup(); vi.mocked(eraseArea).mockRejectedValueOnce(new Error('Out of memory'));
  const result = await extract(base, [box], 'lift', 'person', vi.fn());
  const calls = vi.mocked(eraseArea).mock.calls;
  expect(calls.map((c) => c[3])).toEqual(['detail', 'texture']); expect(calls[1]![1]).toBe(calls[0]![1]); expect(calls[1]![0]).toBe(calls[0]![0]);
  expect(result.fallback).toBe(true); expect(result.object).toBeDefined(); expect(cutOut).toHaveBeenCalledTimes(1);
});
it('does not restart a cancelled extraction with the fallback fill', async()=>{
  const {base}=setup();
  const controller=new AbortController();
  vi.mocked(eraseArea).mockImplementationOnce(async()=>{
    controller.abort();
    throw new DOMException('Stopped','AbortError');
  });
  await expect(extract(base,[box],'lift','person',vi.fn(),controller.signal)).rejects.toMatchObject({name:'AbortError'});
  expect(eraseArea).toHaveBeenCalledTimes(1);
});
