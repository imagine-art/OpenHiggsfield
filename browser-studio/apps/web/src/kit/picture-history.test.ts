// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { usePictureHistory } from './picture-history.ts';

it('reopens redo and selection state, groups drag updates, drops stale futures and caps retained images', () => {
  const { result } = renderHook(() => usePictureHistory('base', {limit:2, useCheckpoints:true}));
  const {set,replace,reset,undo,redo} = result.current[1];
  act(() => { set('mark',true); set('resize',true); set('resized'); set('move',true); undo(); });
  expect(result.current[0]).toEqual({past:['mark'],present:'resized',future:['move']});
  act(() => replace('reselected'));
  const saved = structuredClone(result.current[0]);
  act(() => reset('empty'));
  expect(result.current[1].canRedo).toBe(false);
  act(() => {reset('base',saved); redo();});
  expect(result.current[0]).toEqual({past:['mark','reselected'],present:'move',future:[]});
  act(() => {undo();set('delete',true);redo();});
  expect(result.current[0]).toEqual({past:['mark','reselected'],present:'delete',future:[]});
});
