import { expect, it } from 'vitest';
import { selectRange } from './selection.ts';

it('includes both ends in selection order without duplicating earlier choices', () => {
  const visible = ['a', 'b', 'c', 'd'];
  expect(selectRange(visible, ['a'], 'a', 'c')).toEqual(['a', 'b', 'c']);
  expect(selectRange(visible, ['d', 'c'], 'd', 'a')).toEqual(['d', 'c', 'b', 'a']);
  expect(selectRange(visible, ['d', 'b'], 'b', 'c')).toEqual(['d', 'b', 'c']);
  expect(selectRange(visible, ['a'], 'a', 'missing')).toEqual(['a']);
});
