// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, render, screen } from '@testing-library/react';
import PocketBase, { BaseAuthStore } from 'pocketbase';
import { afterEach, expect, it, vi } from 'vitest';
import { sampleProject } from '@openhiggsfield/studio-core';
import { communityAddress, connectCommunity, disconnectCommunity } from '../../kit/community-host.ts';
import { createCommunityPost, publishAd } from '../../kit/community-publish.ts';
import { parse } from '../../kit/router.ts';
import { Hosted } from './feed.tsx';
import { backup, postRemix, postFilter, publicStory, restore, type Copy, type Post, type Profile } from './hosted.ts';

const url = 'https://community.example.org';
const profile: Profile = { id: 'river', owner: 'ann', handle: 'river-artist', displayName: 'Ann', bio: '',
  blocked: false, collectionId: '123', collectionName: 'studio_profiles' };
const post: Post = { id: 'post1', creator: 'river', title: 'Sky film', caption: 'First light',
  listed: true, blocked: false, created: '', media: 'image.jpg', kind: 'image', credit: '', story: '',
  collectionName: 'studio_posts', collectionId: '234', expand: { creator: profile } };
const client = () => new PocketBase(url, new BaseAuthStore());
afterEach(() => { cleanup(); disconnectCommunity(); vi.unstubAllGlobals(); localStorage.clear(); });

it('allows only secure origins or a local server and keeps filters scoped', () => {
  expect(communityAddress('http://127.0.0.1:8090/')).toBe('http://127.0.0.1:8090');
  for (const bad of ['http://example.net', 'https://example.net/?token=private', 'https://user@example.net', 'file:///folder'])
    expect(() => communityAddress(bad)).toThrow();
  const find = "a' and " + '"' + ' || listed = false';
  const filter = postFilter(client(), find, profile.id);
  expect(filter).toContain('listed = true && blocked = false && creator.blocked = false');
  expect(filter).toContain('title ~ ' + JSON.stringify(find) + ' || caption ~ ' + JSON.stringify(find));
});

it('loads posts from the configured server with a credited profile link and opens a watch-only project', async () => {
  const request = vi.fn(async (address: string) => {
    const target = new URL(address);
    const rows = target.pathname.includes('studio_posts') ? [post] : [profile];
    return Response.json({ items: rows, totalItems: 1, totalPages: 1, page: 1 });
  });
  vi.stubGlobal('fetch', request);
  await connectCommunity(url);
  const page = render(<Hosted path={[]} find=""/>);
  const open = await screen.findByText('Sky film');
  expect(open.closest('a')?.getAttribute('href')).toBe('#/community/projects/post1');
  expect(screen.getByText('@river-artist').getAttribute('href')).toBe('#/@river-artist');
  const path = parse('@river-artist/projects/post1').path;
  expect(path).toEqual(['community', 'creators', '@river-artist', 'projects', 'post1']);
  page.rerender(<Hosted path={path.slice(1)} find=""/>);
  expect(await screen.findByText('First light')).toBeTruthy();
  expect(screen.queryByText('Remix storyboard')).toBeNull();
  expect(screen.getByText('Sign in to save or report').getAttribute('href')).toBe('#/community/cloud');
  expect(request.mock.calls.every(([address]) => new URL(address).origin === url)).toBe(true);
});

it('uploads only selected media and allowlisted storyboard data, retaining credit and enforcing revoked remixes', async () => {
  const film = sampleProject();
  film.shots[0]!.videoId = 'asset_private';
  film.extras.note = 'sensitive note';
  const story = publicStory(film);
  const request = vi.fn(async (_url: string, options: RequestInit) => {
    const body = options.body as FormData;
    expect(body.get('story')).toBe(story);
    expect((body.get('media') as File).type).toBe('image/jpeg');
    expect(body.get('creator')).toBe(profile.id);
    return Response.json(post);
  });
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
  await createCommunityPost(client(), profile, post.title, post.caption, new Blob(['image'], { type: 'image/jpeg' }), story);
  expect(request).toHaveBeenCalledTimes(1);
  expect(story).not.toMatch(/sensitive|asset_private|extras/);
  const remix = postRemix({ ...post, story });
  expect(remix.extras.communityCredit).toBe('Sky film by @river-artist');
  expect(remix.shots[0]?.videoId).toBeUndefined();
  expect(() => postRemix({ ...post, story, listed: false })).toThrow();
  expect(() => postRemix({ ...post, story, blocked: true })).toThrow();
  expect(() => postRemix(post)).toThrow();
});

it('refuses to publish ads or open private files when signed out and refuses incomplete backups', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  const pb = client();
  await expect(publishAd(pb, 'Test', '', new Blob())).rejects.toThrow(/profile/);
  await expect(restore(pb, { owner: 'ann' } as Copy)).rejects.toThrow(/owner/);
  const film = sampleProject();
  film.shots[0]!.videoId = 'asset_missing';
  await expect(backup(pb, 'ann', 'Film', film)).rejects.toThrow(/missing/);
  expect(request).not.toHaveBeenCalled();
});
