// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { creations } from '@openhiggsfield/studio-core';
import { afterEach, expect, it } from 'vitest';
import { LOCAL_MODELS, pixelArt } from '@openhiggsfield/providers';
import { parse } from '../../kit/router.ts';
import Influencer from './index.tsx';
import { acceptsPortrait, applyType, personaPrompt, preset, shuffleInfluencer, toggleLock } from './persona.ts';
import { destination } from './portrait.tsx';

afterEach(() => { cleanup(); localStorage.clear(); creations.items.set([]); });

it('keeps locked traits during shuffle and removes incompatible traits when switching subjects', () => {
  const settings = toggleLock(toggleLock(preset('bold'),'hair'),'mood');
  const mixed = shuffleInfluencer(settings, () => 0);
  expect(mixed.picks.hair).toBe('silver bob');
  expect(mixed.picks.style).not.toBe(settings.picks.style);
  const animal = applyType(mixed, 'animal');
  expect(animal.locked).toEqual(['mood']);
  expect(animal.picks.species).toBe('fox');
  expect(animal.picks.hair).toBeUndefined();
  expect(personaPrompt(animal)).toContain('fox');
  const photo = applyType(animal, 'person', 'local');
  expect(Object.keys(photo.picks)).toEqual(['style','place','mood']);
  expect(personaPrompt(photo)).toContain('reference portrait');
});

it('only offers models that can use the selected input', () => {
  const edit = LOCAL_MODELS.find(m => m.id === 'edit')!;
  const text = LOCAL_MODELS.find(m => m.id === 'z-image')!;
  expect(acceptsPortrait(edit,true)).toBe(true);
  expect(acceptsPortrait(edit,false)).toBe(false);
  expect(acceptsPortrait(text,false)).toBe(true);
  expect(acceptsPortrait(text,true)).toBe(false);
  expect(acceptsPortrait(pixelArt,false)).toBe(false);
});

it('restores the exact design including undo, redo and locked choices across navigation', () => {
  const first = render(<Influencer path={['studio']} query={new URLSearchParams('look=bold')} />);
  fireEvent.click(first.getByLabelText('Lock Hair'));
  fireEvent.click(first.getByText('Surprise me'));
  expect(first.getByText('silver bob').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(first.getByText('Undo'));
  expect(first.getByText('bright colours').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(first.getByText('Redo'));
  expect(first.getByText('bright colours').getAttribute('aria-pressed')).toBe('false');
  first.unmount();
  const second = render(<Influencer path={['studio']} query={new URLSearchParams()} />);
  expect(second.getByLabelText('Lock Hair').getAttribute('aria-pressed')).toBe('true');
  expect(second.getByText('bright colours').getAttribute('aria-pressed')).toBe('false');
});

it('uses the selected finished portrait for wardrobe, product and movement, even if a newer job exists', () => {
  creations.items.set(['newest','selected'].map(id => ({
    id, kind:'image', status:'done', model:'local', modelName:'Studio', provider:'device', prompt:id, createdAt:1, from:'influencer', assetId:id,
  })));
  const view = render(<Influencer path={['studio']} query={new URLSearchParams()}/>);
  fireEvent.click(view.getByLabelText('Choose portrait 2'));
  expect(view.getByText('Try an outfit').getAttribute('href')).toBe('#/apps/outfit-swap?portrait=selected');
  expect(view.getByText('Show a product').getAttribute('href')).toBe('#/apps/commercial-faces?portrait=selected');
  expect(view.getByText('Motion').getAttribute('href')).toContain('ref=selected');
  const route = parse(destination('transfer', 'selected', '', 'video').slice(2));
  expect(route.full).toBe('motion/transfer');
  expect(Object.fromEntries(route.query)).toEqual({ref:'selected', video:'video'});
});
