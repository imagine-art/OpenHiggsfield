// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import Influencer from './index.tsx';

afterEach(cleanup);

it('persists the brief, subject and locks and restores the saved controls after another edit', async () => {
  const view = render(<Influencer path={['studio']} query={new URLSearchParams('look=bold')}/>);
  const button = (name: string) => screen.getByRole('button', {name});
  await screen.findByText('Persona Builder');
  expect(button('silver bob').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(button('Lock Hair'));
  fireEvent.click(button('Surprise me'));
  expect(button('silver bob').getAttribute('aria-pressed')).toBe('true');
  fireEvent.change(screen.getByLabelText('Anything else'), {target:{value:'At sunrise'}});
  fireEvent.click(button('Save draft'));
  await screen.findByText('Reopen draft');
  const saved = screen.getByText(/At sunrise/, {selector:'p'}).textContent;
  fireEvent.click(screen.getByRole('tab',{name:'Animal'}));
  expect(screen.queryByText('silver bob')).toBeNull();
  fireEvent.click(button('Undo'));
  expect(button('silver bob').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(button('Redo'));
  expect(screen.queryByText('silver bob')).toBeNull();
  fireEvent.click(button('Reopen draft'));
  expect(button('Lock Hair').getAttribute('aria-pressed')).toBe('true');
  view.unmount();
  render(<Influencer path={['studio']} query={new URLSearchParams()}/>);
  await screen.findByText('Persona Builder');
  expect(screen.getByText(/At sunrise/, {selector:'p'}).textContent).toEqual(saved);
  expect(button('Lock Hair').getAttribute('aria-pressed')).toBe('true');
});
