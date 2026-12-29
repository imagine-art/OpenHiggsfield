import { promisifyRequest, type UseStore } from 'idb-keyval';
import { toast } from '@openhiggsfield/ui';

/** One saved draft that several tabs may have open. A tab only writes over the copy it has seen. */
export interface SharedDraft<T> {
  load(): Promise<T | undefined>;
  /** False when another tab saved first. Followers have then been given that newer copy. */
  save(value: T): Promise<boolean>;
  /** Calls back with copies saved by other tabs, until the returned function is called.
   * News is left alone while `ready` says no. The next save then finds the newer copy. */
  follow(show: (value: T) => void, ready?: () => boolean): () => void;
}
interface Options<T> {
  /** Turns a stored draft, also one from an earlier version, into today's shape. */
  read?: (saved: unknown) => T;
  /** True when only one tab's own view differs, such as the open panel. It is saved without telling other tabs. */
  same?: (a: T, b: T) => boolean;
  /** More entries of this draft, written in the same transaction. */
  also?: (value: T) => [key: string, value: unknown][];
}

export function sharedDraft<T>(open: () => UseStore, name: string, key: string, { read, same = Object.is, also }: Options<T> = {}): SharedDraft<T> {
  // The draft keeps its place and shape, so books saved before revisions existed still open.
  const mark = key + '.revision';
  const followers = new Map<(value: T) => void, (() => boolean) | undefined>();
  let channel: BroadcastChannel | undefined;
  let seen: string | undefined;
  let shown: T | undefined;
  let queued: T | undefined;

  async function load() {
    const [saved, latest] = await open()('readonly', store => Promise.all([
      promisifyRequest<unknown>(store.get(key)),
      promisifyRequest<{ revision: string } | undefined>(store.get(mark)),
    ]));
    seen = latest?.revision;
    shown = queued = saved === undefined ? undefined : read ? read(saved) : saved as T;
    return shown;
  }
  async function refresh() {
    const value = await load();
    if (value !== undefined) for (const show of followers.keys()) show(value);
  }
  return {
    load,
    async save(value) {
      if (value === shown) return true;
      const quiet = queued !== undefined && same(value, queued);
      queued = value;
      const revision = crypto.randomUUID();
      let before = seen;
      let stale = false;
      try {
        await open()('readwrite', store => new Promise<void>((resolve, reject) => {
          promisifyRequest(store.transaction).then(resolve, reject);
          const check = store.get(mark);
          check.onsuccess = () => {
            before = seen;
            stale = check.result?.revision !== seen;
            if (stale) return;
            try {
              store.put(value, key);
              for (const [name, entry] of also?.(value) ?? []) store.put(entry, name);
              if (quiet) return;
              store.put({ revision }, mark);
              // The next save of this tab may already be queued behind this one.
              seen = revision;
            } catch (error) { reject(error); store.transaction.abort(); }
          };
        }));
      } catch (error) {
        if (seen === revision) seen = before;
        queued = undefined;
        throw error;
      }
      if (stale) { await refresh(); return quiet; }
      if (seen === (quiet ? before : revision)) shown = value;
      if (!quiet) channel?.postMessage(revision);
      return true;
    },
    follow(show, ready) {
      followers.set(show, ready);
      if (!channel && typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(name + '/' + key);
        channel.onmessage = () => {
          if ([...followers.values()].every(ready => !ready || ready())) void refresh().catch(() => toast('Another tab saved a newer version, but it could not be opened here. Reload this page to see it.', { bad: true }));
        };
      }
      return () => {
        followers.delete(show);
        if (followers.size) return;
        channel?.close();
        channel = undefined;
      };
    },
  };
}
export const newerDraft = 'Another tab saved a newer version, so it is shown here. Repeat your last change if it is missing.';
