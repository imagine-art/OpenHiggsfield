// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { sourceDialog } from '../../kit/studio.ts';
import { parse } from '../../kit/router.ts';
import Learn from './index.tsx';

afterEach(cleanup);

it('guides an original prompt to Image, keeping its shape and model without submitting', () => {
  const route=parse('nano-banana-pro-prompt-guide');
  expect(route.path).toEqual(['learn','prompt-guide']);
  render(<Learn path={route.path.slice(1)} query={route.query}/>);
  const button=(name:string)=>screen.getByRole('button',{name});
  fireEvent.click(button('Connect OpenRouter'));
  expect(sourceDialog.get()).toMatchObject({open:true,provider:'openrouter'});
  sourceDialog.set({open:false,reason:''});
  fireEvent.click(button('Poster'));
  const subject=screen.getByRole('textbox',{name:'Subject'});
  fireEvent.change(subject,{target:{value:''}});
  expect((button('Open in Image') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(subject,{target:{value:'Blue tea cup & saucer'}});
  fireEvent.change(screen.getByLabelText('Shape'),{target:{value:'9:16'}});
  fireEvent.click(button('Undo'));
  expect((screen.getByLabelText('Shape') as HTMLSelectElement).value).toBe('1:1');
  fireEvent.click(button('Redo'));
  fireEvent.click(button('Open in Image'));
  const image=parse(location.hash.slice(2));
  expect(image.full).toBe('image/create');
  expect(image.query.get('prompt')).toContain('Blue tea cup & saucer.');
  expect(image.query.get('model')).toBe('openrouter/google/gemini-3-pro-image');
  expect(image.query.get('aspect')).toBe('9:16');
});
