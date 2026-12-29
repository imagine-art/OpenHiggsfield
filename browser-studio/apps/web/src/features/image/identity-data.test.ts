import { expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { checkPortrait, portraitArchive } from './identity-data.ts';

it('flags repeats, small or washed out photos before upload', () => {
  const known = new Set<string>();
  const pixels = Uint8ClampedArray.from([0, 0, 0, 255, 200, 80, 60, 255]);
  expect(() => checkPortrait(511, 1200, pixels, known)).toThrow(/512/);
  expect(() => checkPortrait(512, 512, new Uint8ClampedArray(16), known)).toThrow(/contrast/);
  checkPortrait(512, 512, pixels, known);
  expect(() => checkPortrait(768, 768, pixels, known)).toThrow(/repeated/);
});

it('packs only the prepared images into a real ZIP for training', async () => {
  const files = Array.from({ length: 10 }, (_, i) => new File(['photo' + i], 'portrait-' + i + '.jpg'));
  const zip = await portraitArchive(files);
  const contents = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  expect(Object.keys(contents)).toEqual(files.map(file => file.name));
  expect(new TextDecoder().decode(contents['portrait-9.jpg'])).toBe('photo9');
});
