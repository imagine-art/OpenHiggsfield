import { expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { readProject } from './project.ts';

const project = (layer: object, level: 0 | 6 = 0) => {
  const manifest = { version: 1, back: 'none', selected: 0, base: 0, layers: [{ scale: 1, visible: true, ...layer }] };
  return new Blob([new Uint8Array(zipSync({
    mimetype: strToU8('image/openraster'),
    'openhiggsfield/scene.json': strToU8(JSON.stringify(manifest)),
    'data/layer0.png': strToU8('invalid'),
  }, { level }))]);
};
it('rejects incomplete, compressed and unsupported layer files before decoding any image', async () => {
  for (const file of [new Blob(['incomplete']), project({}, 6), project({ scale: 999 }), project({ angle: 400 }), project({ flipX: 'yes' }), project({}), project({ mask: [{ tool: 'text' }] })]) {
    await expect(readProject(file)).rejects.toThrow(/complete layered file/);
  }
});
