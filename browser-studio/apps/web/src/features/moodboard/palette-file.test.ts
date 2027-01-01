import { expect, it } from 'vitest';
import { paletteFile } from './palette-file.ts';

it('exports the visible order as numbered CSS properties', async () => {
  const file = paletteFile(['#cc1122', '#000000'], 'css');
  expect(file.type).toBe('text/css');
  expect(await file.text()).toBe(':root {\n  --moodboard-1: #cc1122;\n  --moodboard-2: #000000;\n}\n');
});

it('labels each swatch and sizes the sheet to the current palette', async () => {
  const file = paletteFile(['#abcdef', '#123456'], 'svg');
  expect(file.type).toBe('image/svg+xml');
  const svg = await file.text();
  expect(svg).toContain('viewBox="0 0 240 156"');
  expect(svg).toContain('fill="#abcdef"');
  expect(svg).toContain('x="60" y="141">#abcdef</text>');
  expect(svg).toContain('x="180" y="141">#123456</text>');
  expect(await paletteFile(['#123456'], 'svg').text()).toContain('viewBox="0 0 120 156"');
});

it('rejects empty palettes and markup in saved colours', () => {
  for (const format of ['css', 'svg'] as const) {
    expect(() => paletteFile([], format)).toThrow();
    expect(() => paletteFile(['#fff"><script>'], format)).toThrow();
  }
});
