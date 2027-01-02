// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { sources } from '@openhiggsfield/studio-core';
import { providerById } from '@openhiggsfield/providers';
import { QuickSetup } from './quick-setup.tsx';
import { InputStatus } from './composer.tsx';
import { sourceDialog } from './studio.ts';
import { SourceDialog } from './source-dialog.tsx';
import { discover, goals } from './setup-models.ts';
import type { Draft } from './draft.ts';

afterEach(() => {
  cleanup();
  sourceDialog.set({open:false,reason:''});
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('offers an editable browser film before any installation or model probe', () => {
  const close = vi.fn();
  const fetch = vi.fn();
  vi.stubGlobal('fetch',fetch);
  render(<QuickSetup close={close}>{null}</QuickSetup>);
  fireEvent.click(screen.getByRole('button',{ name: 'Advanced' }));
  const entry = screen.getByRole('link',{name:/Try your first film/});
  expect(entry.getAttribute('href')).toBe('#/home?start=film');
  fireEvent.click(entry);
  expect(close).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
});

it('opens the selected provider setup before any paid submission without changing a draft', () => {
  // jsdom does not implement the native dialog top layer.
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  }
  const fetch = vi.fn();
  vi.stubGlobal('fetch',fetch);
  sources.set({});
  const draft = {model:{provider:'fal',name:'Photo studio'},prompt:'Autumn leaves'} as Draft;
  const provider = providerById('fal')!;
  window.location.hash = '#/image';
  render(<><InputStatus draft={draft}/><SourceDialog/></>);
  fireEvent.click(screen.getByRole('button',{name:/Add your .* key/}));
  expect(sourceDialog.get().provider).toBe(provider.id);
  expect(screen.getByText('Connect '+provider.name+' to use Photo studio. Your draft will stay here.')).toBeTruthy();
  expect(screen.getByPlaceholderText('Paste it here')).toBeTruthy();
  expect(screen.getByRole('button',{name:'Test and connect'}).hasAttribute('disabled')).toBe(true);
  expect(draft.prompt).toBe('Autumn leaves');
  expect(fetch).not.toHaveBeenCalled();
});

it('distinguishes a service that did not answer from a checked, missing model',async()=>{
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Error('offline')));
  const found = await discover(goals[0], new AbortController().signal);
  expect(found.issues?.[0]).toMatch(/did not answer/);
  expect(found.options.some(option=>option.available)).toBe(false);
});
