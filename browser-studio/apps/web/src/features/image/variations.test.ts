import { expect, it } from 'vitest';
import { nextSeed, reorder, seedPlan } from './variations.tsx';

it('shows the exact sequential seeds including zero and the end of the nine-digit UI range', () => {
  expect(seedPlan('0', 3)).toEqual([0,1,2]);
  expect(nextSeed('137', 4)).toBe('141');
  expect(nextSeed('999999998', 4)).toBe('2');
  expect(nextSeed('', 2)).toBe('');
  expect(seedPlan('2.5', 1)).toEqual([]);
  expect(seedPlan('3', 20)).toEqual([]);
});

it('keeps the original references and attached drawings when changing their order', () => {
  const first = { name:'top', drawing: { text:'outline' } };
  const next = { name:'middle' };
  const last = { name:'last' };
  const all = [first,next,last];
  expect(reorder(all,2,0)).toEqual([last,first,next]);
  expect(reorder(all,0,1)[1]).toBe(first);
  expect(all).toEqual([first,next,last]);
  expect(reorder(all,0,-1)).toBe(all);
});
