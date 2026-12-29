// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { boards } from '@openhiggsfield/studio-core';
import { afterEach, expect, it } from 'vitest';
import type { Board } from '@openhiggsfield/contracts';
import type { Book } from '../../kit/reference-book.tsx';
import Moodboard from './index.tsx';

afterEach(() => { cleanup(); boards.items.set([]); });

it('reopens a board and can undo and redo version restoration without dropping the later version', async () => {
  const first: Board = { id:'board', createdAt:1, name:'Morning', imageIds:[], note:'First', palette:[] };
  await boards.save(first);
  const open = () => render(<Moodboard path={['board']} query={new URLSearchParams()} />);
  const original = open();
  const save = original.getByRole('button', {name:'Save'}) as HTMLButtonElement;
  await waitFor(() => expect(save.disabled).toBe(false));
  fireEvent.click(save);
  fireEvent.change(original.getByLabelText('Notes'), {target:{value:'Second'}});
  fireEvent.click(save);
  await original.findByText('Saved in this browser');
  original.unmount();
  const next = open();
  const notes = next.getByLabelText('Notes') as HTMLTextAreaElement;
  expect(notes.value).toBe('Second');
  const restore = next.getByRole('button',{name:'Restore'}) as HTMLButtonElement;
  fireEvent.change(next.getByLabelText('Saved versions'),{target:{value:'0'}});
  await waitFor(() => expect(restore.closest('fieldset')?.disabled).toBe(false));
  fireEvent.click(restore);
  expect(notes.value).toBe('First');
  fireEvent.click(next.getByText('Undo'));
  expect(notes.value).toBe('Second');
  fireEvent.click(next.getByText('Redo'));
  expect(notes.value).toBe('First');
  expect((boards.find('board') as Book<Board>).versions?.map(v => v.value.note)).toEqual(['First','Second']);
  await next.findByText('Saved in this browser');
});
