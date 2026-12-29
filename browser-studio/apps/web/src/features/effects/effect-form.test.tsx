// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { run } from '../../kit/studio.ts';
import EffectsPage from './index.tsx';

// Stop at the provider boundary. No request, file upload or model runs.
vi.mock('../../kit/studio.ts',async original=>({
  ...await original<typeof import('../../kit/studio.ts')>(),
  isOn:()=>true,run:vi.fn(),
}));

afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks();});

it('passes both frames, the complete direction and just one request from a preset',async()=>{
  const urls=vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:test');
  localStorage.setItem('openhiggsfield.model.effects.video',JSON.stringify('comfyui/video'));
  localStorage.setItem('openhiggsfield.settings.video',JSON.stringify({
    count:4,aspect:'16:9',resolution:'',duration:'5',voice:'',sound:false,seed:'',extras:{}
  }));
  const view=render(<EffectsPage path={['use']} query={new URLSearchParams('preset=outfit-switch')}/>);
  const start=new File(['first'],'coat.png',{type:'image/png'});
  const end=new File(['last'],'jacket.png',{type:'image/png'});
  const generate=screen.getByRole('button',{name:'Generate clip'}) as HTMLButtonElement;
  expect(generate.disabled).toBe(true);
  const slots=view.container.querySelectorAll('.slot');
  expect(slots).toHaveLength(2);
  fireEvent.drop(slots[0]!,{dataTransfer:{files:[start]}});
  fireEvent.drop(slots[1]!,{dataTransfer:{files:[end]}});
  expect(urls).toHaveBeenCalledTimes(2);
  expect(generate.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('New outfit'),{target:{value:'red jacket'}});
  fireEvent.change(screen.getByLabelText('Extra direction (optional)'),{target:{value:'Avoid camera movement.'}});
  expect(generate.disabled).toBe(false);
  fireEvent.click(generate);
  await waitFor(()=>expect(run).toHaveBeenCalledTimes(1));
  const [request,from]=vi.mocked(run).mock.calls[0]!;
  expect(from).toBe('effects/outfit-switch');
  expect(request.start?.blob).toBe(start);
  expect(request.end?.blob).toBe(end);
  expect(request.prompt).toContain('red jacket');
  expect(request.prompt).toMatch(/Avoid camera movement\.$/);
});
