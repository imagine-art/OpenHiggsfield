// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useDraft } from '../../kit/draft.ts';
import { ShotDraft, useShotFileLifetime } from './draft.tsx';
import { cameraFrom } from './camera.tsx';
import { Frames } from './frames.tsx';
import { toMedia } from '../../kit/media.ts';

const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', async (original) => ({
  ...await original<typeof import('idb-keyval')>(),
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => stored.set(key, value),
}));

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:' + Math.random());
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); localStorage.clear(); stored.clear(); });

function Studio() {
  const [mode, change] = useState<'frames'|'references'>('frames');
  const [camera, move] = useState(() => cameraFrom(new URLSearchParams()));
  const draft = useDraft({ kind: 'video', from: 'video', model: 'comfyui/wan-vace', mode });
  useShotFileLifetime(draft);
  return <>
    <ShotDraft tab="create" draft={draft} workspace={{ camera, mode }} restore={value => {
      move(value.camera); change(value.mode!);
    }}/>
    <button onClick={() => {
      draft.setSlot('start', toMedia(new Blob(['A'], { type: 'image/jpeg' }), 'A'));
      draft.setSlot('end', toMedia(new Blob(['B'], { type: 'image/jpeg' }), 'B'));
      draft.setSlot('audio', toMedia(new Blob(['speech'], { type: 'audio/wav' }), 'voice'));
      draft.setReferences([toMedia(new Blob(['C'], { type: 'image/jpeg' }), 'C')]);
      draft.setPrompt('Canoe at dusk'); draft.set({ duration: '4' });
      move({ moves: ['pan-left'], timing: 'sequence' });
    }}>Attach</button>
    <output>{draft.prompt} {draft.now.duration} {camera.moves.join()}</output>
    <Frames draft={draft} changeMode={change}/>
  </>;
}

it('undoes frame swaps as one change and saves a private copy without object URLs', async () => {
  const view = render(<Studio/>);
  const click = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }));
  const frames = () => Array.from(document.querySelectorAll<HTMLImageElement>('.slot img')).map(image => image.alt);
  click('Attach');
  expect(frames()).toEqual(['A', 'B']);
  click('Swap frames');
  expect(frames()).toEqual(['B', 'A']);
  click('Undo');
  expect(frames()).toEqual(['A', 'B']);
  click('Redo');
  expect(frames()).toEqual(['B', 'A']);
  click('Save draft');
  await screen.findByText('Reopen draft');
  expect(JSON.stringify([...stored.values()])).not.toContain('blob:');
  view.unmount();
  localStorage.clear();
  render(<Studio/>);
  fireEvent.click(await screen.findByText('Reopen draft'));
  await waitFor(() => expect(frames()).toEqual(['B', 'A']));
  expect(screen.getByText('Canoe at dusk 4 pan-left')).toBeTruthy();
  expect(screen.getByText('voice')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'References' }));
  expect(screen.getByAltText('C')).toBeTruthy();
  click('Undo');
  expect(frames()).toEqual(['B', 'A']);
});
