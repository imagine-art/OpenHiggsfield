// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDocumentHistory } from './use-document-history.ts';

afterEach(cleanup);
it('keeps local blobs, groups related edits, and resets when a document changes', () => {
  const media = new Blob(['contents']);
  const apply = vi.fn();
  const { result } = renderHook(() => useDocumentHistory({ name: 'Original', media }, apply));
  act(() => {
    result.current.record({ name: 'Fi', media }, 'typing');
    result.current.record({ name: 'Film', media }, 'typing');
    result.current.record({ name: 'Film', media: new Blob(['changed']) });
  });
  expect(apply).not.toHaveBeenCalled();
  expect(result.current.canUndo).toBe(true);
  act(() => result.current.undo());
  expect(apply.mock.lastCall![0].media).toBe(media);
  expect(apply.mock.lastCall![0].name).toBe('Film');
  fireEvent.keyDown(window, { key: 'z', metaKey: true });
  expect(apply.mock.lastCall![0].name).toBe('Original');
  fireEvent.keyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
  expect(apply.mock.lastCall![0].name).toBe('Film');
  act(() => result.current.record({ name: 'Other', media }));
  expect(result.current.canRedo).toBe(false);
  act(() => result.current.reset({ name: 'Next', media }));
  expect(result.current.canUndo || result.current.canRedo).toBe(false);
});
it('defers shortcuts to dialogs and text fields', () => {
  const apply = vi.fn();
  const { result } = renderHook(() => useDocumentHistory<string>('before', apply));
  act(() => result.current.record('after'));
  const dialog = document.body.appendChild(document.createElement('dialog'));
  dialog.open = true;
  fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
  dialog.remove();
  const text = document.body.appendChild(document.createElement('input'));
  fireEvent.keyDown(text, { key: 'z', ctrlKey: true });
  text.remove();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
  expect(apply).toHaveBeenCalledWith('before');
});
