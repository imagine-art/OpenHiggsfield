// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { projects, sampleProject } from '@openhiggsfield/studio-core';
import { FILMS } from '../../kit/films.ts';
import Community from './index.tsx';
import { exampleProject, STUDIO_HANDLE } from './credit.ts';
import { readRemix, remixLink } from './remix.ts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  projects.items.set([]);
  localStorage.clear();
  location.hash = '';
});

it('keeps plain credits through a second remix while excluding private fields', () => {
  const project = exampleProject(FILMS[0]!);
  project.extras.private = 'not for sharing';
  const raw = new URL(remixLink(project, location.href, 'Sky')).hash.split('?')[1];
  const text = new URLSearchParams(raw).get('remix')!;
  expect(text).not.toContain('private');
  expect(readRemix(text).extras).toEqual({ communityCredit: 'After the Storm · Studio Library · Sky' });
  expect(readRemix(JSON.stringify({ ...sampleProject(), credit: { href: 'file:///x' } })).extras).toEqual({});
});

it('opens the studio profile and a credited project, saves it and remixes without touching the original', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const profile = ['creators', '@' + STUDIO_HANDLE];
  const film = FILMS[0]!;
  const page = render(<Community path={profile} query={new URLSearchParams()}/>);
  expect(screen.getByRole('link', { name: /After the Storm/ }).getAttribute('href')).toBe('#/@studio-library/projects/' + film.id);
  page.rerender(<Community path={[...profile, 'projects', film.id]} query={new URLSearchParams()}/>);
  expect(screen.getByLabelText(film.title).getAttribute('src')?.split('?')[0]).toBe('./reel/' + film.cover + '.mp4');
  fireEvent.click(screen.getByText('Save film'));
  expect(screen.getByText('Remove saved film')).toBeTruthy();
  page.unmount();
  render(<Community path={['projects', film.id]} query={new URLSearchParams()}/>);
  expect(screen.getByText('Remove saved film')).toBeTruthy();
  fireEvent.click(screen.getByText('Remix in Cinema Studio'));
  await waitFor(() => expect(location.hash).toMatch(/^#\/cinema\/project_/));
  expect(projects.items.get()[0]?.extras.communityCredit).toBe(film.title + ' · Studio Library');
});
