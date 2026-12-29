import { useCallback, useEffect, useState } from 'react';
import type PocketBase from 'pocketbase';
import { ClientResponseError, type RecordModel } from 'pocketbase';
import type { Creation, MediaKind, Project } from '@openhiggsfield/contracts';
import { addCreation, exportBundle, exportEditBundle, readBundle, readEditBundle, type Edit } from '@openhiggsfield/studio-core';
import { checkMedia, fileName } from '../../kit/media.ts';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { creditOf, withCredit } from './credit.ts';
import { shareSettings } from './shot.ts';
import { readStoryboard } from './remix.ts';
import { snapshot, type Permission } from './project-links.ts';

import { createCommunityPost, type Profile, type Post } from '../../kit/community-publish.ts';
export type { Profile, Post } from '../../kit/community-publish.ts';
export { acceptedMedia, maxPost } from '../../kit/community-publish.ts';
export interface Bookmark extends RecordModel { post: string; expand?: { post?: Post } }
export interface Copy extends RecordModel {
  owner: string; title: string; data: string; kind: MediaKind | 'cinema' | 'edit'; created: string;
}
export interface CloudProps { pb: PocketBase; account: RecordModel | null }
export interface MemberProps { pb: PocketBase; account: RecordModel }

export function communityError(error: unknown) {
  if (error instanceof ClientResponseError) {
    if (error.status === 401) return 'Your session ended. Sign in again to continue.';
    if (error.status === 403 || error.status === 404) return 'This item is unavailable or access changed. Refresh the page.';
    if (error.status === 429) return 'Too many requests. Wait a minute before trying again.';
    if (error.status === 400) return 'The community could not save this. Check the fields and look for a duplicate.';
    return 'Could not reach the community. Check the address and your connection.';
  }
  return error instanceof Error ? error.message : 'Could not complete that request. Please try again.';
}

// Periodic reads reconcile changes made on other devices. Never show a previous member's data.
export function useRemote<T>(key: string, load: () => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [result, received] = useState<{ key: string; value?: T; error?: string }>();
  const refresh = useCallback(() => setVersion(x => x + 1), []);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      clearTimeout(timer);
      try {
        const value = await load();
        if (active) received({ key, value });
      } catch (error) {
        if (active) received({ key, error: communityError(error) });
      } finally {
        if (active) timer = setTimeout(read, 45_000);
      }
    }
    const focus = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', focus);
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [key, version, refresh]);
  return { ...(result?.key === key ? result : {}), refresh };
}

export function memberFilter(pb: PocketBase, owner: string) {
  return pb.filter('owner = {:owner}', { owner });
}
export function postFilter(pb: PocketBase, find: string, creator?: string) {
  return ['listed = true && blocked = false && creator.blocked = false',
    find && pb.filter('(title ~ {:q} || caption ~ {:q} || tags ~ {:q} || creator.handle ~ {:q} || creator.displayName ~ {:q} || modelName ~ {:q})', { q: find.replace(/^[@#]/, '') }),
    creator && pb.filter('creator = {:creator}', { creator })
  ].filter(Boolean).join(' && ');
}
export const postUrl = (post: Post) => '#/community/projects/' + encodeURIComponent(post.id);
export const creatorUrl = (creator: Profile) => '#/@' + encodeURIComponent(creator.handle);
export const postByCreator = (post: Post) => post.expand?.creator ? creatorUrl(post.expand.creator) + '/projects/' + encodeURIComponent(post.id) : postUrl(post);
const maxCopy = 128 * 1024 * 1024;

export function publicStory(project: Project) {
  return snapshot(project, 'remix').storyboard;
}

export function postRemix(post: Post) {
  const author = post.expand?.creator;
  if (!author || author.blocked || !post.listed || post.blocked || !post.story || post.summary) throw Error('This storyboard is no longer shared.');
  const project = readStoryboard(post.story);
  project.title = 'Remix of ' + post.title;
  return withCredit(project, [post.title + ' by @' + author.handle, creditOf(project.extras.communityCredit)].filter(Boolean).join(' · '));
}

export const projectFilter = '(story != "" || summary != "")';
export const shotFilter = 'story = "" && summary = ""';

export async function publishPost(pb: PocketBase, creator: Profile, title: string, caption: string, media: Blob | undefined, project?: Project, creation?: Creation, prompts = false, permission: Permission = 'read', tags = '') {
  const shared = project && snapshot({ ...project, title }, permission);
  return createCommunityPost(pb, creator, title, caption, media, shared?.storyboard, creditOf(project?.extras.communityCredit),
    creation?.model ? creation.modelName : '', prompts ? shareSettings(creation) : '',
    permission === 'read' ? shared?.summary : '', tags);
}

export async function backup(pb: PocketBase, owner: string, title: string, source: Blob | Project | Edit) {
  let data: Blob, kind: Copy['kind'], name: string;
  if (source instanceof Blob) {
    kind = checkMedia(source, title);
    data = source;
    name = fileName('media', data.type);
  } else if ('clips' in source) {
    if (source.room) throw Error('Export this project in Editing Room, then upload its archive to your private cloud library.');
    data = await exportEditBundle(source);
    name = 'timeline.ohfedit';
    kind = 'edit';
  } else {
    const bundle = await exportBundle(source);
    if (bundle.missing) throw Error('Restore the missing project files before backing up.');
    data = bundle.file;
    name = 'film.json';
    kind = 'cinema';
  }
  if (!data.size || data.size > maxCopy) throw Error('Save a smaller project. The backup limit is 128 MB.');
  return pb.collection<Copy>('studio_vault').create({
    owner, title: title.slice(0, 140) || 'Untitled', kind, data: new File([data], name, { type: data.type })
  });
}

export async function restore(pb: PocketBase, copy: Copy) {
  const currentUser = () => pb.authStore.isValid && pb.authStore.record?.id === copy.owner;
  if (!currentUser()) throw Error('Sign in as the owner to restore this copy.');
  const token = await pb.files.getToken();
  const response = await fetch(pb.files.getURL(copy, copy.data, { token }), {
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store'
  });
  if (!response.ok || Number(response.headers.get('content-length')) > maxCopy) throw Error('This copy could not be opened. Refresh and try again.');
  const file = await response.blob();
  if (!file.size || file.size > maxCopy || !currentUser()) throw Error('Could not restore this copy. Check your account and try again.');
  if (copy.kind === 'cinema') {
    const bundle = await readBundle(await file.text(), inspectSharedMedia);
    return 'cinema/' + (await bundle.importCopy()).id;
  }
  if (copy.kind === 'edit') {
    const bundle = await readEditBundle(file, inspectSharedMedia);
    return 'editor/' + (await bundle.importCopy()).id;
  }
  if (checkMedia(file, copy.title) !== copy.kind) throw Error('The file type changed. Choose a different backup.');
  await inspectSharedMedia(file);
  await addCreation(file, { from: 'upload', kind: copy.kind, prompt: '', title: copy.title, modelName: 'Community backup' });
  return 'library';
}
