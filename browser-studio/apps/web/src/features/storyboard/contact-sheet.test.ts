import { newShot } from '@openhiggsfield/studio-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contactSheet, contain, lines, sheetLayout } from './contact-sheet.ts';

afterEach(() => vi.unstubAllGlobals());

describe('storyboard contact sheet', () => {
  it('allocates cards in timeline order with bounded dimensions', () => {
    const sheet = sheetLayout(8);
    expect(sheet.cards).toHaveLength(8);
    expect(sheet.cards[1]!.y).toBe(sheet.cards[0]!.y);
    expect(sheet.cards[2]!.y).toBeGreaterThan(sheet.cards[0]!.y);
    expect(sheet.height).toBeLessThan(2400);
    expect(sheetLayout(1).height).toBeLessThan(sheetLayout(3).height);
    expect(() => sheetLayout(0)).toThrow();
    expect(() => sheetLayout(9)).toThrow();
  });
  it('contains portrait and wide images without cropping or distortion', () => {
    expect(contain(100, 200, 300, 200)).toEqual({x: 100, y: 0, width: 100, height: 200});
    expect(contain(600, 200, 300, 200)).toEqual({x: 0, y: 50, width: 300, height: 100});
    expect(() => contain(0, 1, 300, 200)).toThrow();
  });
  it('wraps words and grapheme clusters into bounded lines and indicates truncation', () => {
    const width = (s: string) => Array.from(new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(s)).length;
    expect(lines('hello world', width, 6, 3)).toEqual(['hello', 'world']);
    expect(lines('你好世界你好世界', width, 4, 2)).toEqual(['你好世界', '你好世界']);
    expect(lines('abcdefghijkl', width, 4, 2)).toEqual(['abcd', 'efg…']);
    expect(lines('👩‍🚀👩‍🚀👩‍🚀', width, 2, 2)).toEqual(['👩‍🚀👩‍🚀', '👩‍🚀']);
  });
  it.each([
    [[3, 3, 3], '3 shots · 9s · 16:9'],
    [[1.5, 2], '2 shots · 3.5s · 16:9'],
    [[2.6, 2.4, 4.8, 2.4], '4 shots · 12.2s · 16:9'],
    [[3.63, 1.71, 3.43, 3.43, 3.43], '5 shots · 15.63s · 16:9'],
  ])('writes the total of %j without extra decimals', async (lengths, header) => {
    const drawn: string[] = [];
    vi.stubGlobal('document', { createElement: () => ({
      getContext: () => ({ fillRect() {}, measureText: (text: string) => ({ width: text.length }), fillText: (text: string) => drawn.push(text) }),
      toBlob: (done: (blob: Blob) => void) => done(new Blob(['png'])),
    }) });
    await contactSheet({ title: 'Test', aspect: '16:9', images: {}, shots: lengths.map(durationSec => newShot({ durationSec })) });
    expect(drawn[1]).toBe(header);
  });
});
