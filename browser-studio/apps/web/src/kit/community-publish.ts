import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import { fileName } from './media.ts';
import { inspectSharedMedia } from './duration.ts';

export interface Profile extends RecordModel {
  photo?: string; headline?: string; website?: string; country?: string;
  owner: string; handle: string; displayName: string; bio: string; blocked: boolean;
}
export interface Post extends RecordModel {
  modelName?: string; settings?: string; tags?: string; summary?: string;
  creator: string; title: string; caption: string; listed: boolean; blocked: boolean;
  created: string; media: string; kind: 'image' | 'video' | 'storyboard'; story: string; credit: string;
  expand?: { creator?: Profile };
}
export const maxPost = 64 * 1024 * 1024;

export const acceptedMedia = 'image/png,image/jpeg,image/gif,image/avif,image/webp,video/webm,video/mp4';

export async function createCommunityPost(pb: PocketBase, creator: Profile, title: string, caption: string, media: Blob | undefined, story = '', credit = '', modelName = '', settings = '', summary = '', tags = '') {
  if (!title.trim()) throw Error('Give your post a title.');
  if (title.trim().length > 120 || caption.trim().length > 1500) throw Error('Shorten the title or description before sharing.');
  if (summary && story) throw Error('Choose read-only access or allow a remix.');
  const fields = {
    creator: creator.id, listed: true, title: title.trim(), caption: caption.trim(),
    story, credit, summary, tags: tags.trim()
  };
  if (!media) {
    if (!story && !summary) throw Error('Choose a storyboard, picture or clip before sharing.');
    return pb.collection<Post>('studio_posts').create({ ...fields, kind: 'storyboard' });
  }
  const mime = media.type.split(';')[0]!;
  if (!acceptedMedia.split(',').includes(mime)) throw Error('Pick a picture or an MP4 or WebM video.');
  if (!media.size || media.size > maxPost) throw Error('Choose a file up to 64 MB.');
  await inspectSharedMedia(media);
  return pb.collection<Post>('studio_posts').create({
    ...fields,
    media: new File([media], fileName('post', mime), { type: mime }),
    kind: mime.startsWith('image/') ? 'image' : 'video',
    modelName: modelName.slice(0, 160), settings
  });
}

export async function myCreatorProfile(pb: PocketBase) {
  const owner = pb.authStore.record?.id;
  if (!owner || !pb.authStore.isValid) return;
  const list = await pb.collection<Profile>('studio_profiles').getList(1, 1, {
    filter: pb.filter('owner = {:owner} && blocked = false', { owner }), requestKey: null
  });
  return list.items[0];
}

export async function publishAd(pb: PocketBase, title: string, caption: string, media: Blob): Promise<string> {
  const creator = await myCreatorProfile(pb);
  if (!creator) throw Error('Set up your public profile in Community before publishing.');
  const post = await createCommunityPost(pb, creator, title, caption, media);
  return '#/community/projects/' + encodeURIComponent(post.id);
}
