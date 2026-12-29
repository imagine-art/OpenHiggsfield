// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { STUDIOS } from '@openhiggsfield/catalog';
import GuidedMovie from './index.tsx';
import { listDrafts, loadDraft, starter, storeDraft } from './draft.ts';

// jsdom has no canvas or object URLs. The browser scenario covers artwork and movie output.
vi.mock('./timeline.ts',()=>({illustration:async()=>new Blob(['preview'])}));
vi.stubGlobal('URL',class extends URL {
  static override createObjectURL() { return 'blob:preview'; }
  static override revokeObjectURL() {}
});
afterEach(cleanup);
const button = (name:string)=>screen.getByRole('button',{name});
const edit = (name:string,value:string)=>fireEvent.change(screen.getByLabelText(name),{target:{value}});
it('stores reviewed card scenes, history and the selected scene through reopen',async()=>{
  const studio=STUDIOS.find(s=>s.id==='musical')!;
  const mount=()=>render(<GuidedMovie studio={studio} query={new URLSearchParams()} url={false}/>);
  const view=mount();
  await screen.findByLabelText('Recipient');
  edit('Recipient','Iona');
  fireEvent.click(button('Preview movie'));
  await screen.findByText(/Review your new details/);
  fireEvent.click(button('Update card'));
  await waitFor(()=>expect(button('Undo').hasAttribute('disabled')).toBe(false));
  fireEvent.click(button('Scene 2'));
  const caption=()=>screen.getByLabelText<HTMLTextAreaElement>('Scene caption').value;
  expect(caption()).toBe('For Iona');
  edit('Scene caption','For Iona and Kai');
  fireEvent.click(button('Undo'));
  expect(caption()).toBe('For Iona');
  fireEvent.click(button('Redo'));
  expect(caption()).toBe('For Iona and Kai');
  await screen.findByText('Saved');
  view.unmount();
  mount();
  await screen.findByLabelText('Scene caption');
  expect(caption()).toBe('For Iona and Kai');
});
it('keeps product-link imports from overwriting a separate commercial',async()=>{
  const studio=STUDIOS.find(s=>s.id==='ads')!;
  const saved=starter(studio);
  await storeDraft(saved);
  render(<GuidedMovie studio={studio} query={new URLSearchParams()} url/>);
  await screen.findByLabelText('Product name');
  edit('Product name','Ceramic cups');
  edit('Opening message','Small batches');
  fireEvent.click(button('Use these three scenes'));
  await waitFor(()=>expect(screen.getByLabelText<HTMLTextAreaElement>('Scene caption').value).toBe('Ceramic cups'));
  await screen.findByText('Saved');
  expect((await listDrafts(studio.id)).length).toBe(2);
  expect(await loadDraft(saved.id,studio.id)).toEqual(saved);
});
