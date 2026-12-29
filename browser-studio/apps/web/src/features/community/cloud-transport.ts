import type PocketBase from 'pocketbase';
import { ClientResponseError, type RecordModel } from 'pocketbase';
import { LIMIT } from '../../kit/media.ts';
import { kinds, restoreCopy, type Copy, type Upload } from './cloud-copies.ts';

const collection = 'studio_cloud_assets';
export interface CloudItem extends RecordModel, Copy {
  owner: string;
  payload: string;
  bytes: number;
  mime: string;
  digest: string;
  created: string;
}

export function cloudError(e: unknown) {
  if (e instanceof ClientResponseError) {
    if (e.status === 404) return 'This copy is gone or the cloud library is missing. Refresh the list or ask your organizer to update the server.';
    if (e.status === 401 || e.status === 403) return 'Sign in again with a verified account to use cloud storage.';
    if (e.status === 429) return 'The server is busy. Wait a minute and try syncing again.';
    if (e.status === 413) return 'This file is larger than your server accepts. Ask the administrator about upload limits.';
    if (e.status === 400) return 'The server could not save this version. Refresh your cloud library and check the file size.';
  } else if (e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)) return e.message;
  return 'Could not reach your cloud library. Check your connection and try again.';
}

// Same file with revised notes or settings is a new version. A retry of
// identical content can reuse the original, even after a lost response.
async function fingerprint(copy: Copy, file: Blob) {
  const header = JSON.stringify([copy.kind, copy.details, file.type]);
  const bytes = await new Blob([header, file]).arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function cloudTransport(client: PocketBase, user: string) {
  const records = client.collection<CloudItem>(collection);
  const owner = client.filter('owner = {:user}', { user });
  const request = (signal: AbortSignal) => ({
    signal, requestKey: null, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer'
  } as const);
  const check = (signal: AbortSignal) => {
    signal.throwIfAborted();
    const account = client.authStore.record;
    if (!client.authStore.isValid || account?.id !== user || account.collectionName !== 'users' || !account.verified)
      throw Error('Sign in again with a verified account to open your cloud library.');
  };
  function verified(row: CloudItem) {
    if (row.owner !== user || row.collectionName !== collection || !/^[a-zA-Z0-9]{15}$/.test(row.id) ||
      !Object.hasOwn(kinds, row.kind) || typeof row.title !== 'string' || typeof row.details !== 'string' ||
      !row.title || row.title.length > 140 || row.details.length > 48_000 ||
      typeof row.mime !== 'string' || !row.mime || row.mime.length > 255 || !/^[a-zA-Z0-9_-]+\.bin$/.test(row.payload) ||
      !Number.isSafeInteger(row.bytes) || row.bytes <= 0 || row.bytes > LIMIT || !/^[a-f0-9]{64}$/.test(row.digest))
      throw Error('The cloud library returned an invalid version. Check the server address in My cloud.');
    return row;
  }
  return {
    key: 'cloud.' + client.baseURL + '/' + user,
    host: new URL(client.baseURL).host,
    async list(signal: AbortSignal) {
      check(signal);
      const rows = await records.getFullList({ ...request(signal), filter: owner, sort: '-created,id' });
      check(signal);
      return rows.map(verified);
    },
    watch(refresh: () => void, unavailable: () => void) {
      let stopped = false;
      const subscriptions = [
        records.subscribe('*', refresh, { filter: owner, fields: 'id' }),
        client.realtime.subscribe('PB_CONNECT', refresh)
      ];
      for (const request of subscriptions) void request.then(() => {
        if (!stopped) refresh();
      }, () => { if (!stopped) unavailable(); });
      return () => {
        stopped = true;
        for (const request of subscriptions) void request.then(stop => stop()).catch(() => {
          console.warn('The cloud server could not confirm that live updates stopped.');
        });
      };
    },
    async upload(copy: Upload, signal: AbortSignal) {
      check(signal);
      if (copy.details.length > 48_000) throw Error('This file has too much text to sync. Shorten the notes or prompt.');
      const file = await copy.file();
      check(signal);
      if (!file.size || file.size > LIMIT) throw Error('Choose a non-empty file or project up to 100 MB including media.');
      const digest = await fingerprint(copy, file);
      check(signal);
      const existing = async () => {
        const options = { ...request(signal), filter: owner + client.filter(' && digest = {:digest}', { digest }) };
        return (await records.getList(1, 1, options)).items[0];
      };
      let row = await existing();
      if (!row) {
        check(signal);
        try {
          row = await records.create({
            owner: user, kind: copy.kind, title: copy.title, details: copy.details,
            mime: file.type, bytes: file.size, digest,
            payload: new File([file], 'studio.bin', { type: 'application/octet-stream' })
          }, request(signal));
        } catch (error) {
          check(signal);
          // Another device might have uploaded the same version meanwhile.
          row = await existing().catch(() => { check(signal); throw error; });
          if (!row) throw error;
        }
      }
      check(signal);
      return verified(row!);
    },
    async restore(row: CloudItem, signal: AbortSignal) {
      check(signal);
      verified(row);
      const token = await client.files.getToken(request(signal));
      check(signal);
      const url = client.files.getURL({ collectionName: collection, id: row.id }, row.payload, { token, download: true });
      const response = await fetch(url, {
        signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
      });
      if (!response.ok || !response.body || Number(response.headers.get('content-length')) > row.bytes)
        throw Error('Could not download this copy. Refresh the list and check your sign-in.');
      // An intermediary can omit Content-Length. Cap the stream at the
      // expected size before asking the browser to hash or decode the file.
      let bytes = 0;
      const bounded = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, stream) {
          bytes += chunk.byteLength;
          if (bytes > row.bytes) throw Error('The download is larger than expected. Refresh your library and try again.');
          stream.enqueue(chunk);
        }
      }));
      const data = await new Response(bounded).blob();
      const file = data.slice(0, data.size, row.mime);
      check(signal);
      if (file.size !== row.bytes || await fingerprint(row, file) !== row.digest)
        throw Error('This download was incomplete or changed. Please retry or upload another version.');
      check(signal);
      return restoreCopy(row, file, signal);
    },
    async remove(row: CloudItem, signal: AbortSignal) {
      check(signal);
      await records.delete(verified(row).id, request(signal));
    }
  };
}
export type CloudTransport = ReturnType<typeof cloudTransport>;
