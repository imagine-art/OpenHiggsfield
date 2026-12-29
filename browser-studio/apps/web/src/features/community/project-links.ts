import type { Project } from '@openhiggsfield/contracts';
import { normalizeProject } from '@openhiggsfield/studio-core';
import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import { communityClient } from '../../kit/community-host.ts';
import { creditOf } from './credit.ts';
import { readStoryboard, storyboard } from './remix.ts';

export type Permission = 'read' | 'remix';
export interface Invitation extends RecordModel {
  owner: string; recipient: string; permission: Permission;
  title: string; summary: string; storyboard: string;
}

const validId = (s: string) => /^[a-zA-Z0-9]{15}$/.test(s);
export const sharingClient = communityClient;

export function privateAddress(id: string, address = location.href) {
  if (!validId(id)) throw Error('This project link is incomplete.');
  const url = new URL(address);
  url.search = '';
  url.hash = '/community/projects?invite=' + id;
  return url.href;
}

export function snapshot(source: Project, permission: Permission) {
  const credit = permission === 'remix' ? creditOf(source.extras.communityCredit) : '';
  const clean = storyboard(normalizeProject(source), credit);
  const title = clean.title.trim() || 'Untitled film';
  const summary = [clean.aspect, ...(credit ? ['Source credit · ' + credit] : []), ...clean.shots.map((s, i) =>
    (i + 1) + '. ' + s.title + ' · ' + s.durationSec + 's\n' + s.action)].join('\n\n');
  const content = permission === 'remix' ? JSON.stringify(clean) : '';
  if (title.length > 300 || summary.length > 160000 || content.length > 160000)
    throw Error('Shorten the title or storyboard before sharing it.');
  return { permission, title, summary, storyboard: content };
}

export function projectLinks(client: PocketBase) {
  const records = client.collection<Invitation>('studio_shares');
  const user = () => {
    const id = client.authStore.record?.id;
    if (!id || !client.authStore.isValid) throw Error('Sign in to your team again to use project links.');
    return id;
  };
  async function read(id: string) {
    const account = user();
    if (!validId(id)) throw Error('This project link is incomplete.');
    const record = await records.getOne(id, { requestKey: null });
    if (record.id !== id || ![record.owner, record.recipient].includes(account) || user() !== account)
      throw Error('This link belongs to a different account.');
    return record;
  }
  return {
    read,
    async list() {
      const owner = user();
      const rows = await records.getFullList({ fields: 'id,title,permission,recipient,owner,created', sort: '-created', requestKey: null });
      if (user() !== owner) throw Error('Sign in again to see your private links.');
      return rows.filter(row => row.owner === owner);
    },
    async grant(project: Project, recipient: string, permission: Permission) {
      const owner = user();
      if (!validId(recipient) || owner === recipient) throw Error('Ask another team member for their account ID.');
      return records.create({ ...snapshot(project, permission), owner, recipient });
    },
    async revoke(id: string) {
      if ((await read(id)).owner !== user()) throw Error('Only the sender can revoke this link.');
      return records.delete(id);
    },
    async remix(id: string) {
      // Recheck at import time, including if the preview has been open for a while.
      const record = await read(id);
      if (record.permission !== 'remix' || !record.storyboard) throw Error('This storyboard is read-only.');
      const copy = readStoryboard(record.storyboard);
      copy.title = 'Remix of ' + copy.title;
      return copy;
    },
  };
}
