// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDraft } from '../../kit/draft.ts';
import { fit, run } from '../../kit/studio.ts';
import { Frames } from './frames.tsx';

vi.mock('../../kit/studio.ts', async original => ({
  ...await original<typeof import('../../kit/studio.ts')>(), run:vi.fn()
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); });

const still = (name:string) => ({ kind:'image' as const, blob:new Blob([name],{type:'image/png'}), name, url:'blob:'+name });
const first = still('Start'), last = still('Finish'), reference = still('Look');
function Controls() {
  const [mode,setMode] = useState<'frames'|'references'>('frames');
  const draft = useDraft({ from:'video', kind:'video', model:'comfyui/video', mode });
  return <>
    <button onClick={() => {
      draft.setSlot('start',first);
      draft.setSlot('end',last);
      draft.setReferences([reference]);
    }}>Load both</button>
    <button onClick={() => draft.setReferences([reference,first,last])}>Load three pictures</button>
    <Frames draft={draft} changeMode={setMode}/>
    <button onClick={() => void draft.send('Turn left')}>Prepare</button>
  </>;
}

it('keeps both frame slots while sending only the active picture mode', async () => {
  const view = render(<Controls/>);
  fireEvent.click(view.getByText('Load both'));
  fireEvent.click(view.getByText('References'));
  expect(view.getByAltText('Look')).toBeTruthy();
  fireEvent.click(view.getByText('Prepare'));
  await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
  const a = fit(vi.mocked(run).mock.calls[0]![0]);
  expect(a.start?.blob).toBe(reference.blob);
  expect(a.end).toBeUndefined();
  expect(a.references).toBeUndefined();
  fireEvent.click(view.getByText('Frames'));
  expect(view.getByAltText('Start')).toBeTruthy();
  expect(view.getByAltText('Finish')).toBeTruthy();
  fireEvent.click(view.getByText('Prepare'));
  await waitFor(() => expect(run).toHaveBeenCalledTimes(2));
  const b = fit(vi.mocked(run).mock.calls[1]![0]);
  expect(b.start?.blob).toBe(first.blob);
  expect(b.end?.blob).toBe(last.blob);
  expect(b.references).toBeUndefined();
  fireEvent.click(view.getByText('References'));
  expect(view.getByAltText('Look')).toBeTruthy();
});

it('blocks loss of a third reference when a two-frame input is chosen', () => {
  const view = render(<Controls/>);
  fireEvent.click(view.getByText('Load three pictures'));
  fireEvent.click(view.getByText('Frames'));
  for(const name of ['Look','Start','Finish'])expect(view.getByAltText(name)).toBeTruthy();
  expect(view.getByRole('tab',{name:'References'}).getAttribute('aria-selected')).toBe('true');
  expect(run).not.toHaveBeenCalled();
});
