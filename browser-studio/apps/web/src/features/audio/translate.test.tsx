// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Translate } from './translate.tsx';
import { checked, currentTake, firstScript, fitRate, newLines, takeKey, translations } from './translate-track.ts';

afterEach(cleanup);
const line=newLines([{id:'line',start:.375,length:2,text:'Bonjour.'}])[0]!;
it('preserves timing, speaker and source across translation, refusing a partial response',()=>{
  const transcript=[line,{...line,id:'next',start:3,speaker:1 as const}];
  expect(()=>translations(transcript,'["Hello"]')).toThrow('every line');
  expect(()=>translations(transcript,'[null,"Hello"]')).toThrow('every line');
  const result=translations(transcript,'["Good morning.","Hello."]');
  expect(result[1]).toMatchObject({start:3,length:2,speaker:1,text:'Hello.',source:'Bonjour.'});
  expect(()=>checked(result,4)).toThrow('Line 2');
  expect(checked(result,5)).toEqual(result);
  expect(()=>checked([{...result[1]!,start:NaN}],5)).toThrow('inside');
});
it('allows a new placement without synthesizing again and limits faster speech',()=>{
  const text={...line,text:'Good morning.'};
  const file=new Blob(['voice']);
  const ready={...text,take:{key:takeKey(firstScript,text),file}};
  expect(currentTake(firstScript,{...ready,start:1,length:2.5})).toBe(file);
  expect(currentTake(firstScript,{...ready,text:'different'})).toBeUndefined();
  expect(currentTake(firstScript,{...ready,speaker:1})).toBeUndefined();
  expect(currentTake({...firstScript,language:'Spanish'},ready)).toBeUndefined();
  expect(fitRate(1,ready,0)).toBe(1);
  expect(fitRate(2.4,ready,0)).toBe(1.2);
  expect(()=>fitRate(2.8,ready,0)).toThrow('Line 1');
});
it('keeps a timed dub editable through undo, redo and reopening a saved draft',async()=>{
  const page=render(<Translate/>);
  fireEvent.click(screen.getByRole('tab',{name:'Timed dub'}));
  fireEvent.click(screen.getByText('Try a line'));
  const words=()=>screen.getByLabelText('Words to speak') as HTMLTextAreaElement;
  fireEvent.change(words(),{target:{value:'Come back at noon.'}});
  fireEvent.click(screen.getByText('Undo'));
  expect(words().value).toBe('See you at dawn.');
  fireEvent.click(screen.getByText('Redo'));
  expect(words().value).toBe('Come back at noon.');
  fireEvent.click(screen.getByText('Save draft'));
  await screen.findByText('Draft saved on this device.');
  page.unmount();
  render(<Translate/>);
  await screen.findByText('Opened the saved draft.');
  expect(words().value).toBe('Come back at noon.');
  fireEvent.click(screen.getByText('Delete saved draft'));
  await screen.findByText(/Saved draft removed/);
});
