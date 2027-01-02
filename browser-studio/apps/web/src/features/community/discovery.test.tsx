// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MOVES } from '@openhiggsfield/catalog';
import { edits, flows, newEdit, newShot, projects } from '@openhiggsfield/studio-core';
import { FILMS, filmProject, filmRoute } from '../../kit/films.ts';
import { parse } from '../../kit/router.ts';
import { useWork } from '../../kit/work.ts';
import { Showcase } from './showcase.tsx';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  projects.items.set([]); flows.items.set([]); edits.items.set([]);
  location.hash = '';
});

it('makes independent text-only remixes without copying preview media', () => {
  const original = FILMS[0]!;
  const one = filmProject(original);
  const two = filmProject(original);
  expect(one.id).not.toBe(two.id);
  expect(one.shots[0]?.id).not.toBe(two.shots[0]?.id);
  expect(one.shots.map(s => s.action)).toEqual(original.shots);
  expect(one.shots.some(s => s.imageId || s.videoId)).toBe(false);
});
it('preserves the camera move, action and timing for each example shot', () => {
  for (const film of FILMS) {
    filmProject(film).shots.forEach((shot, i) => {
      const { full, query } = parse(filmRoute(film, i, 'video').slice(2));
      expect(full).toBe('video/create');
      expect(query.get('prompt')).toContain(shot.action);
      expect(query.get('duration')).toBe(String(shot.durationSec));
      expect(query.get('move')).toBe(shot.move);
      expect(MOVES.some(move => move.id === shot.move)).toBe(true);
    });
  }
});
it('opens a still prompt without video settings', () => {
  const film = FILMS[1]!;
  const { full, query } = parse(filmRoute(film, 1, 'image').slice(2));
  expect(full).toBe('image/create');
  expect(query.get('prompt')).toContain(film.look);
  expect(query.has('move') || query.has('duration')).toBe(false);
});
it('wraps selection and passes the displayed film to the save control', () => {
  const toggle = vi.fn();
  render(<Showcase films={FILMS} saved={[]} toggle={toggle}/>);
  fireEvent.click(screen.getByRole('button', { name: 'Previous film' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save film' }));
  expect(toggle).toHaveBeenCalledWith(FILMS.at(-1)!.id);
  fireEvent.click(screen.getByRole('button', { name: 'Next film' }));
  expect(screen.getByRole('heading', { name: FILMS[0]!.title })).toBeTruthy();
});
it('does not create a project until the viewer requests a remix', async () => {
  render(<Showcase films={FILMS} saved={[]} toggle={vi.fn()}/>);
  fireEvent.click(screen.getByText('Watch & Explore'));
  expect(projects.items.get()).toHaveLength(0);
  fireEvent.click(screen.getByText('Remix in Cinema Studio'));
  await waitFor(() => expect(location.hash).toMatch(/^#\/cinema\/project_/));
  expect(projects.items.get()[0]?.shots).toHaveLength(3);
});
it('indexes saved films, edits and canvases by most recent update', () => {
  const film = filmProject(FILMS[0]!);
  const edit = newEdit();
  projects.items.set([{ ...film, updatedAt: 1 }]);
  edits.items.set([{ ...edit, updatedAt: 3 }]);
  flows.items.set([{ id: 'a', name: 'Sample', updatedAt: 2, nodes: [], edges: [] }]);
  const { result } = renderHook(useWork);
  expect(result.current.map(item => item.href)).toEqual(['#/editor/' + edit.id, '#/canvas/a', '#/cinema/' + film.id]);
});
it('rounds the length of a film whose shots were cut on the beat', () => {
  projects.items.set([{ ...filmProject(FILMS[0]!), aspect: '16:9', shots: [2.6, 2.4, 4.8, 2.4].map(durationSec => newShot({ durationSec })) }]);
  const { result } = renderHook(useWork);
  expect(result.current[0]?.about).toBe('4 shots · 12.2s · 16:9');
});
