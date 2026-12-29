// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import {fireEvent,render,screen} from '@testing-library/react';
import {expect,test,vi} from 'vitest';
import {parse} from '../../kit/router.ts';
import {sourceDialog} from '../../kit/studio.ts';
import {readGreeting,wrapMessage} from './card-art.ts';
import {cardTrackKey,Cards} from './cards.tsx';

const card={recipient:'Ali',occasion:'Welcome home',sender:'Sara',message:'The porch light is on.',theme:'night',sound:'song',voice:'af_heart',music:'Acoustic'} as const;
test('the music follows every word while a new paper colour reuses the take',()=>{
  expect(parse('musical-cards').full).toBe('audio/cards');
  expect(readGreeting(card)).toBe('Welcome home, Ali! The porch light is on. From Sara.');
  expect(cardTrackKey({...card,theme:'apricot'})).toBe(cardTrackKey(card));
  for(const key of ['recipient','occasion','sender','message','music'] as const)
    expect(cardTrackKey({...card,[key]:'Changed'})).not.toBe(cardTrackKey(card));
  const token='M'.repeat(190);
  const lines=wrapMessage(token,26,s=>s.length);
  expect(lines.join('')).toBe(token);
  expect(lines.every(s=>s.length<=26)).toBe(true);
});

test('song setup is offered before submission and the saved card restores every word',async()=>{
  const drawText=vi.fn();
  const mock=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    save:vi.fn(),restore:vi.fn(),scale:vi.fn(),createLinearGradient:()=>({addColorStop:vi.fn()}),
    beginPath:vi.fn(),roundRect:vi.fn(),stroke:vi.fn(),translate:vi.fn(),rotate:vi.fn(),
    fillRect:vi.fn(),fillText:drawText,fill:vi.fn(),arc:vi.fn(),ellipse:vi.fn(),measureText:(s:string)=>({width:s.length*24})
  } as unknown as CanvasRenderingContext2D);
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  const page=render(<Cards/>);
  fireEvent.change(screen.getByLabelText('For'),{target:{value:'Jo'}});
  expect(drawText).toHaveBeenCalledWith('Jo',480,239,738);
  fireEvent.change(screen.getByLabelText('Sound'),{target:{value:'song'}});
  expect((screen.getByText('Make song and card') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByText('Connect ElevenLabs'));
  expect(sourceDialog.get().reason).toMatch(/ElevenLabs/);
  fireEvent.click(screen.getByText('Save draft'));
  await screen.findByText(/Draft saved/);
  page.unmount();
  const reopened=render(<Cards/>);
  await screen.findByText(/Opened the saved draft/);
  expect((screen.getByLabelText('For') as HTMLInputElement).value).toBe('Jo');
  expect((screen.getByLabelText('Sound') as HTMLSelectElement).value).toBe('song');
  reopened.unmount();
  mock.mockRestore();vi.unstubAllGlobals();
});
