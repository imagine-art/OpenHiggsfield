import { ClientResponseError, type default as PocketBase } from 'pocketbase';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { checkMedia } from '../../kit/media.ts';

export type Category = 'contest' | 'grant' | 'earn';
export interface Summary {
  id: string;
  category: Category;
  title: string;
  brief: string;
  rules: string;
  reward: string;
  opens: number;
  closes: number;
  ends: number;
  phase: 'Open' | 'Review' | 'Voting' | 'Results';
  owner: boolean;
  judge: boolean;
  mine: boolean;
  count: number;
  winners: string[];
}
export interface Entry {
  id: string;
  state: 'pending' | 'approved' | 'declined';
  media: string;
  post?: string;
  kind: 'image' | 'video';
  invited: boolean;
  joined: boolean;
  recipient: boolean;
  teamSize: number;
  confirmed: number;
  creator?: string;
  statement?: string;
  evidence?: string;
  feedback?: string;
  submitted?: number;
  contacts?: { email: string; accepted?: number }[];
  receipt?: string;
  votes?: number;
  award?: 'awarded' | 'sent' | 'received';
  canAward?: boolean;
}
export interface Competition extends Summary {
  vote: string;
  seats: number;
  jury?: { email: string; hasVoted: boolean }[];
  history?: { action: string; entry: string; user: string; at: number }[];
  entries: Entry[];
}
export interface Directory { manager: boolean; more: boolean; items: Summary[] }

export const kindTitle = { contest: 'Contest', grant: 'Grant', earn: 'Campaign' };
export const localTime = (timestamp: number) => new Date(timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const route = (category: Category, id = '') => {
  const path = { contest: 'contests/community', grant: 'grants', earn: 'earn' }[category];
  return '#/' + path + (id ? '?event=' + encodeURIComponent(id) : '');
};
export const accept = 'image/jpeg,image/png,image/webp,video/mp4,video/webm';
export async function request<T>(pb: PocketBase, input: Record<string, unknown>, file?: File): Promise<T> {
  const account = pb.authStore.record;
  if (!account?.verified) throw Error('Verify your email in Community before continuing.');
  const payload = JSON.stringify(input);
  let body: { payload: string } | FormData = { payload };
  if (file) {
    if (!file.size || file.size > 64 * 1024 * 1024 || !accept.split(',').includes(file.type)) throw Error('Choose a JPEG, PNG, WebP, MP4 or WebM file up to 64 MB.');
    checkMedia(file, file.name);
    await inspectSharedMedia(file);
    body = new FormData();
    body.append('payload', payload);
    body.append('entry', file, 'entry.' + file.type.split('/')[1]);
  }
  if (pb.authStore.record?.id !== account.id) throw Error('The community account changed. Check your entry again.');
  return pb.send<T>('/api/studio/competitions', { method: 'POST', body, requestKey: null });
}

export function message(error: unknown) {
  if (error instanceof ClientResponseError) {
    if (error.status === 401 || error.status === 403) return 'Sign in with your verified community email and check your role.';
    if (error.status === 404) return 'This competition could not be found. Check your link or ask the host to enable contests.';
    if (error.status === 400) return error.response?.message || 'Check the form, file and deadline, then try again.';
    if (error.status === 413) return 'That file is too large. Try a smaller version.';
    if (error.status === 429) return 'Wait a minute, then try again.';
    return 'Could not reach the competition host. Check the address, reload and review your entry before retrying.';
  }
  return error instanceof Error ? error.message : 'Could not save this change. Reload and try again.';
}
