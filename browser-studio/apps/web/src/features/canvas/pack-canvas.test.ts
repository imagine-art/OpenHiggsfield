import { expect, it, vi } from 'vitest';
import type { Flow } from '@openhiggsfield/contracts';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { packCanvas, readCanvas } from './pack-canvas.ts';

const view = { x: -420, y: 91, k: 1.5 };
const flow: Flow = {
  id: 'original', updatedAt: 1, name: 'Workshop',
  nodes: [
    { id: 'box_first', type: 'upload', x: -8, y: 42, data: { assetId: 'private-a', key: 'private-key' } },
    { id: 'box_last', type: 'enlarge', x: 352, y: 42, data: { result: 'private-b', runState: 'done', runKey: 'private-a' } },
  ],
  edges: [{ id: 'line_1', from: 'box_first', to: 'box_last', input: 'image' }],
};
const pack = () => packCanvas(flow, view, async id => new Blob([id === 'private-a' ? 'original' : 'result'], { type: 'image/png' }));

it('bundles inputs and results without browser IDs and restores layout under a fresh ID', async () => {
  const inspect = vi.fn();
  const archive = await pack();
  expect(await archive.text()).not.toContain('private-');
  const imported = await readCanvas(archive, inspect);
  expect(inspect).toHaveBeenCalledTimes(2);
  expect(imported.flow.id).not.toBe(flow.id);
  expect(imported.flow).toMatchObject({ name: flow.name, edges: flow.edges, view });
  expect(imported.flow.nodes[0]).toMatchObject({ x: -8, y: 42, data: { assetId: 'media/1.png' } });
  expect(await imported.sources.get('media/2.png')!.text()).toBe('result');
});
it('rejects broken archives and foreign file references before any writes', async () => {
  await expect(packCanvas(flow, view, async () => undefined)).rejects.toThrow(/missing/);
  const files = unzipSync(new Uint8Array(await (await pack()).arrayBuffer()));
  const manifest = JSON.parse(strFromU8(files['canvas.json']!));
  manifest.nodes[0].data.assetId = 'asset_existing';
  files['canvas.json'] = strToU8(JSON.stringify(manifest));
  await expect(readCanvas(new Blob([zipSync(files, { level: 0 })]), vi.fn())).rejects.toThrow(/complete Canvas/);
  await expect(readCanvas(new Blob(['other']))).rejects.toThrow(/complete Canvas/);
});
