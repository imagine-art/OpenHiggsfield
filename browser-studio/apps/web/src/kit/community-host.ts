import PocketBase, { BaseAuthStore, type RecordModel } from 'pocketbase';
import { useSyncExternalStore } from 'react';

// Never infer the host from a shared link or reuse credentials from another service.
// Persist the chosen server only. Each tab uses an in-memory, email-verified session.
const HOST_KEY = 'openhiggsfield.community.host';
export const defaultCommunity = import.meta.env.STUDIO_COMMUNITY_ORIGIN || import.meta.env.VITE_COMMUNITY_URL?.trim() || '';
interface Session { pb: PocketBase | null; account: RecordModel | null }
let session: Session = { pb: null, account: null };
let forget: (() => void) | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
const publish = (next: Session) => {
  session = next;
  for (const fn of listeners) fn();
};

export function communityAddress(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw Error('Enter the full community address, starting with https://.'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) ||
      url.username || url.password || url.search || url.hash) {
    throw Error('Use a secure community address without a password, query or link fragment.');
  }
  return url.href.replace(/\/+$/, '');
}

export function communityClient(address: string) {
  const pb = new PocketBase(communityAddress(address), new BaseAuthStore());
  pb.beforeSend = (url, options) => ({
    url, options: { ...options, redirect: 'error', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }
  });
  return pb;
}

function activate(pb: PocketBase | null) {
  forget?.();
  clearInterval(timer);
  if (session.pb) {
    session.pb.cancelAllRequests();
    session.pb.authStore.clear();
    void session.pb.realtime.unsubscribe().catch(() => {
      console.warn('The previous community could not confirm disconnection. The local session was cleared.');
    });
  }
  publish({ pb, account: null });
  if (!pb) return;
  forget = pb.authStore.onChange((_token, record) => {
    const valid = pb.authStore.isValid && record?.collectionName === 'users' && record.verified === true;
    publish({ pb, account: valid ? record : null });
    clearInterval(timer);
    if (valid) timer = setInterval(() => {
      if (!pb.authStore.isValid) pb.authStore.clear();
    }, 15000);
  });
}

export async function connectCommunity(address: string) {
  const pb = communityClient(address);
  await pb.collection('studio_profiles').getList(1, 1, { fields: 'id' });
  try { localStorage.setItem(HOST_KEY, pb.baseURL); } catch { /* Session only. */ }
  activate(pb);
}

export function disconnectCommunity() {
  try { localStorage.setItem(HOST_KEY, ''); } catch { /* Session only. */ }
  activate(null);
}

let address = defaultCommunity;
try { address = localStorage.getItem(HOST_KEY) ?? address; }
catch { /* The configured community still works without browser storage. */ }
try { if (address) activate(communityClient(address)); }
catch { /* An invalid address can be replaced in My cloud. */ }

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
export function useCommunityHost(): Session {
  return useSyncExternalStore(subscribe, () => session, () => session);
}
