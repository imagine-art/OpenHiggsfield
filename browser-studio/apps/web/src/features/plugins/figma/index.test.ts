import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import hosts from './index.ts';

const host = hosts[0]!;
const input = {
  title: 'Sketch', kind: 'image' as const, filename: 'artwork.png' as const, bytes: new Uint8Array([1, 2, 3]),
  width: 640, height: 480, seconds: 0,
};

// Exercise the script as shipped in the ZIP, with Figma's document API supplied by the test.
function session() {
  const source = {
    id: '4:3', name: 'Cover', absoluteRenderBounds: { x: 50, y: 10, width: 200, height: 300 },
    exportAsync: vi.fn(async () => input.bytes),
  };
  const layer = { resize: vi.fn(), remove: vi.fn() };
  const ui = { postMessage: vi.fn(), onmessage: undefined as unknown as (request: object) => Promise<void> };
  const figma = {
    currentPage: { id: '4:1', selection: [source] }, ui, showUI: vi.fn(), on: vi.fn(), commitUndo: vi.fn(),
    createRectangle: vi.fn(() => layer),
    createImage: vi.fn(() => ({ hash: 'photo', getSizeAsync: async () => input })),
    viewport: { center: { x: 400, y: 300 }, scrollAndZoomIntoView: vi.fn() },
  };
  runInNewContext(String(host.setup!['code.js']), { figma, __html__: host.setup!['ui.html'] });
  const target = { id: source.id, page: figma.currentPage.id };
  const add = (position: string) => ui.onmessage({ ...target, type: 'insert', position, name: 'Picture', bytes: input.bytes });
  return { figma, source, layer, ui, target, add };
}

it('ships the offline installer and sample license with each supported picture', async () => {
  const files = await host.build(input);
  const manifest = JSON.parse(String(files['manifest.json']));
  expect(manifest.networkAccess.allowedDomains).toEqual(['none']);
  expect(files[manifest.main]).toContain('figma.showUI');
  expect(files[manifest.ui]).toContain('Add layer');
  expect(files['LICENSE-figma-samples.md']).toContain('Copyright (c) 2021 Figma');
  await expect(host.build({ ...input, width: 4097 })).rejects.toThrow(/4096/);
  await expect(host.build({ ...input, kind: 'video', filename: 'artwork.mp4' })).rejects.toThrow(/picture/);
});

it('exports only the chosen node and limits the longest side', async () => {
  const { ui, source, target, figma } = session();
  source.absoluteRenderBounds.width = 8192;
  await ui.onmessage({ type: 'export', ...target });
  expect(source.exportAsync).toHaveBeenCalledWith({ format: 'PNG', contentsOnly: true, constraint: { type: 'SCALE', value: .5 } });
  expect(ui.postMessage).toHaveBeenCalledWith({ type: 'png', bytes: input.bytes, name: 'Cover', scaled: true });
  expect(figma.createRectangle).not.toHaveBeenCalled();
});

it.each([
  { position: 'beside', x: 274, y: 10, width: 200, height: 150 },
  { position: 'over', x: 50, y: 10, width: 200, height: 300 },
  { position: 'center', x: 80, y: 60, width: 640, height: 480 },
])('adds a separately undoable layer at $position', async ({ position, x, y, width, height }) => {
  const { add, figma, layer } = session();
  if (position === 'center') figma.currentPage.selection = [];
  await add(position);
  expect(layer.resize).toHaveBeenCalledWith(width, height);
  expect(layer).toMatchObject({ x, y, name: 'Picture', fills: [{ type: 'IMAGE', imageHash: 'photo', scaleMode: 'FIT' }] });
  expect(figma.currentPage.selection).toEqual([layer]);
  expect(figma.commitUndo).toHaveBeenCalledOnce();
});

it('cancels a stale insertion and removes an incomplete layer on a host error', async () => {
  const { add, figma, layer, ui, source } = session();
  const pending = add('over');
  figma.currentPage.selection = [];
  await pending;
  expect(figma.createRectangle).not.toHaveBeenCalled();
  expect(ui.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
  figma.currentPage.selection = [source];
  layer.resize.mockImplementationOnce(() => { throw new Error('Layer locked'); });
  await add('beside');
  expect(layer.remove).toHaveBeenCalledOnce();
  expect(figma.commitUndo).not.toHaveBeenCalled();
});
