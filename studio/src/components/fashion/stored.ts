"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useStorageClaimed } from "@/components/storage-claim";
import { currentDraftScope } from "@/lib/viewer-storage";

/**
 * A small localStorage-backed value that survives reloads (a wizard's progress). The server and the
 * first client render see `initial`, so hydration matches; the saved value arrives right after.
 */
const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { raw: string | null; value: unknown }>();
/** Values that couldn't be saved (private mode, full storage) live here for this page's life. */
const memory = new WeakMap<object, Map<string, unknown>>();

function read<T>(key: string, initial: T, restore: (value: unknown) => T): T {
  const drafts = memory.get(currentDraftScope());
  if (drafts?.has(key)) return drafts.get(key) as T;
  try {
    const raw = localStorage.getItem(key);
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value as T;
    const value = raw ? restore(JSON.parse(raw)) : initial;
    cache.set(key, { raw, value });
    return value;
  } catch {
    return initial;
  }
}

function write<T>(key: string, value: T) {
  try {
    const raw = JSON.stringify(value);
    localStorage.setItem(key, raw);
    cache.set(key, { raw, value });
    memory.get(currentDraftScope())?.delete(key);
  } catch {
    const scope = currentDraftScope();
    const drafts = memory.get(scope) ?? new Map();
    drafts.set(key, value);
    memory.set(scope, drafts);
  }
  listeners.get(key)?.forEach((l) => l());
}

export function useStoredReducer<S, A>(key: string, reducer: (s: S, a: A) => S, initial: S, restore: (value: unknown) => S): [S, (a: A) => void] {
  const claimed = useStorageClaimed();
  const subscribe = useCallback(
    (cb: () => void) => {
      const set = listeners.get(key) ?? new Set();
      set.add(cb);
      listeners.set(key, set);
      const onStorage = (e: StorageEvent) => e.key === key && cb();
      window.addEventListener("storage", onStorage);
      return () => {
        set.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    [key],
  );
  const state = useSyncExternalStore(
    subscribe,
    () => claimed ? read(key, initial, restore) : initial,
    () => initial,
  );
  const dispatch = useCallback(
    (a: A) => {
      if (!claimed) return;
      const next = reducer(read(key, initial, restore), a);
      write(key, next);
    },
    [key, reducer, initial, claimed, restore],
  );
  return [state, dispatch];
}
