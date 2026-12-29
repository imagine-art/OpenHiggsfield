// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {expect,test} from 'vitest';
import {editChannel,separateChannel} from './voice-audio.ts';
import {VoiceStudio} from './voice-studio.tsx';

test('both cut files reassemble and changing a word leaves every outside sample untouched',()=>{
  const input=Float32Array.of(-.25,.125,.25,.375,.5);
  const first=editChannel(input,0,3),second=editChannel(input,3,input.length);
  expect([...first,...second]).toEqual([...input]);
  expect([...editChannel(input,1,3,Float32Array.of(-1))]).toEqual([-.25,-1,.375,.5]);
  expect([...input]).toEqual([-.25,.125,.25,.375,.5]);
  expect(()=>editChannel(input,1,6)).toThrow(/range/);
});
test('adding separated speech back to the residual preserves each channel and its tail',()=>{
  const input=Float32Array.of(.25,.5,-.125,-.25);
  const speech=Float32Array.of(.125,.2,.25);
  const background=separateChannel(input,speech);
  input.forEach((s,i)=>expect(background[i]!+(speech[i]??0)).toBeCloseTo(s));
});
test('voice tools reopen a saved draft and never restore approval',async()=>{
  const page=render(<VoiceStudio clone/>);
  const approval=screen.getByRole('checkbox') as HTMLInputElement;
  expect(approval.disabled).toBe(true);
  expect((screen.getByRole('button',{name:'Make speech'}) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Voice tool'),{target:{value:'design'}});
  const script=screen.getByLabelText('Words to speak') as HTMLTextAreaElement;
  fireEvent.change(script,{target:{value:'A new line.'}});
  fireEvent.click(screen.getByText('Undo'));
  expect(script.value).not.toBe('A new line.');
  fireEvent.click(screen.getByText('Redo'));
  expect(script.value).toBe('A new line.');
  fireEvent.change(screen.getByLabelText('Voice tool'),{target:{value:'clone'}});
  fireEvent.click(screen.getByText('Save draft'));
  await screen.findByText(/Draft saved/);
  page.unmount();
  const next=render(<VoiceStudio clone/>);
  await waitFor(()=>expect((screen.getByLabelText('Words to speak') as HTMLTextAreaElement).value).toBe('A new line.'));
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  next.unmount();
});
