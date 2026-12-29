import { expect, it, vi } from 'vitest';
import { sampleProject } from '@openhiggsfield/studio-core';
import { privateAddress, projectLinks, sharingClient, snapshot, type Invitation } from './project-links.ts';

const owner = 'owner1234567890', recipient = 'guest1234567890', id = 'grant1234567890';

it('only includes the addressed invitation ID and rejects an unsafe team address', () => {
  expect(privateAddress(id, 'https://studio.test/app?secret=private#/library')).toBe(
    'https://studio.test/app#/community/projects?invite=' + id);
  expect(() => privateAddress('../history', 'https://studio.test/')).toThrow();
  expect(() => sharingClient('http://team.test')).toThrow();
  expect(() => sharingClient('https://name:secret@team.test')).toThrow();
});

it('separates a shot list from the editable snapshot and strips local media and notes', () => {
  const film = sampleProject();
  film.shots[0]!.videoId = 'asset_notshared';
  film.extras.secret = 'hidden';
  const read = snapshot(film, 'read');
  expect(read.summary).toContain(film.shots[0]!.title);
  expect(read.storyboard).toBe('');
  const editable = snapshot(film, 'remix');
  expect(editable.storyboard).not.toMatch(/asset_notshared|hidden/);
  expect(JSON.parse(editable.storyboard).characters).toHaveLength(film.characters.length);
});

it('rechecks account and permission on every copy, and revokes only the invitation', async () => {
  const film = sampleProject();
  const client = sharingClient('https://team.test');
  let user = owner;
  vi.spyOn(client.authStore, 'record', 'get').mockImplementation(() => ({ id: user, collectionId: 'users', collectionName: 'users' }));
  vi.spyOn(client.authStore, 'isValid', 'get').mockReturnValue(true);
  const records = client.collection<Invitation>('studio_shares');
  const links = projectLinks(client);
  let row: Invitation | undefined;
  vi.spyOn(records, 'create').mockImplementation(async data => (row = { ...data, id } as Invitation) as never);
  vi.spyOn(records, 'getOne').mockImplementation(async () => {
    if (!row) throw Error('revoked');
    return row as never;
  });
  const remove = vi.spyOn(records, 'delete').mockImplementation(async () => { row = undefined; return true; });
  await expect(links.grant(film, owner, 'remix')).rejects.toThrow();
  await links.grant(film, recipient, 'read');
  user = recipient;
  await expect(links.remix(id)).rejects.toThrow(/read-only/);
  await expect(links.revoke(id)).rejects.toThrow(/sender/);
  user = owner;
  await links.grant(film, recipient, 'remix');
  user = 'uninvited';
  await expect(links.read(id)).rejects.toThrow(/account/);
  user = recipient;
  const copy = await links.remix(id);
  expect(copy.id).not.toEqual(film.id);
  expect(copy.shots[0]!.action).toBe(film.shots[0]!.action);
  user = owner;
  await links.revoke(id);
  expect(remove).toHaveBeenCalledWith(id);
  user = recipient;
  await expect(links.remix(id)).rejects.toThrow(/revoked/);
  expect(copy.title).toBe('Remix of ' + film.title);
});
