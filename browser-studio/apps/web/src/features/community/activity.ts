import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import { postFilter, projectFilter, shotFilter, type Profile } from './hosted.ts';

export interface Comment extends RecordModel {
  creator: string;
  post: string;
  message: string;
  created: string;
  expand?: { creator?: Profile };
}
export type Subject = 'comment' | 'profile';
interface Report extends RecordModel {
  reason: string;
  expand?: { profile?: Profile; comment?: Comment };
}

export function activity(client: PocketBase) {
  const likes = client.collection('studio_likes');
  const comments = client.collection<Comment>('studio_comments');
  const reports = (subject: Subject) => client.collection<Report>('studio_' + subject + '_reports');
  const count = async (name: string, filter: string) =>
    (await client.collection(name).getList(1, 1, { fields: 'id', filter, requestKey: null })).totalItems;

  return {
    async profile(creator: string) {
      const filter = postFilter(client, '', creator);
      const [liked, projects, shots] = await Promise.all([
        count('studio_likes', client.filter('post.creator = {:creator}', { creator })),
        count('studio_posts', filter + ' && ' + projectFilter),
        count('studio_posts', filter + ' && ' + shotFilter)
      ]);
      return { liked, projects, shots };
    },
    async reaction(post: string, creator?: string) {
      const filter = client.filter('post = {:post}', { post });
      const [total, mine] = await Promise.all([
        count('studio_likes', filter),
        creator ? likes.getList(1, 1, {
          filter: filter + client.filter(' && creator = {:creator}', { creator }),
          fields: 'id', requestKey: null
        }) : undefined
      ]);
      return { total, id: mine?.items[0]?.id };
    },
    async react(post: string, creator: string, id?: string) {
      if (id) await likes.delete(id);
      else await likes.create({ creator, post });
    },
    comments(post: string, page: number) {
      return comments.getList(page, 12, {
        filter: client.filter('post = {:post}', { post }),
        expand: 'creator', sort: '-created,-id', requestKey: null
      });
    },
    post: (post: string, creator: string, message: string) =>
      comments.create({ post, creator, message: message.trim() }),
    remove: (id: string) => comments.delete(id),
    report: (subject: Subject, id: string, reason: string) =>
      reports(subject).create({ [subject]: id, reason: reason.trim(), owner: client.authStore.record?.id }),
    review: (subject: Subject) => reports(subject).getList(1, 10, {
      filter: 'resolved = false', expand: subject === 'profile' ? 'profile' : 'comment.creator',
      sort: 'created,id', requestKey: null
    }),
    decide: (subject: Subject, report: string, hide: boolean) =>
      client.send('/api/studio/community/review', { method: 'POST', body: { subject, report, hide } })
  };
}
