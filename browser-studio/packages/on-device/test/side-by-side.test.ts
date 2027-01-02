import { describe, expect, it } from 'vitest';
import { drawGrid, gridMoment, gridSeconds, planGrid, type GridLayout } from '../src/side-by-side.ts';

describe('the arrangement', () => {
  it('fits every count, layout and shape inside 1920 pixels without overlaps', () => {
    for (const count of [2, 3, 4]) for (const layout of ['row', 'column', 'grid'] as GridLayout[]) for (const ratio of [16 / 9, 9 / 16, 1, 2.39]) {
      const { width, height, cells } = planGrid(count, layout, ratio);
      expect(Math.max(width, height)).toBeLessThanOrEqual(1920);
      expect(Math.max(width, height)).toBeGreaterThan(1850);
      expect([width % 2, height % 2]).toEqual([0, 0]);
      for (const c of cells) {
        expect(c.width / c.height).toBeCloseTo(ratio, 1);
        expect(c.x >= 0 && c.y >= 0 && c.x + c.width <= width && c.y + c.height <= height).toBe(true);
      }
      cells.forEach((a, i) => cells.slice(i + 1).forEach(b =>
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)));
    }
  });
  it('centres a third clip under two others', () => {
    const { width, cells } = planGrid(3, 'grid', 16 / 9);
    expect(Math.abs(cells[2]!.x + cells[2]!.width / 2 - width / 2)).toBeLessThanOrEqual(2);
  });
  it('asks for two to four clips', () => { expect(() => planGrid(1, 'row', 1)).toThrow('two to four'); expect(() => planGrid(5, 'row', 1)).toThrow('two to four'); });
});
it('ends with the longest clip, or the shortest when asked, and never runs past a minute', () => {
  expect(gridSeconds([3, 5], 'hold')).toBe(5); expect(gridSeconds([3, 5], 'stop')).toBe(3); expect(gridSeconds([3, 90], 'repeat')).toBe(60);
  expect(gridMoment(4, 3, 'hold')).toBe(3); expect(gridMoment(4, 3, 'repeat')).toBe(1);
});
it('shortens a long name to its cell and draws none when it is empty', () => {
  const words: string[] = [];
  const g = new Proxy({ measureText: (s: string) => ({ width: s.length * 40 }), fillText: (s: string) => words.push(s) }, { get: (t, k) => k in t ? t[k as keyof typeof t] : () => {}, set: () => true });
  drawGrid(g as unknown as CanvasRenderingContext2D, planGrid(2, 'row', 16 / 9), [{ name: 'A very long model name with a version and a date' }, { name: ' ' }], false);
  expect(words).toHaveLength(1);
  expect(words[0]).toMatch(/^A very long .*…$/);
});
