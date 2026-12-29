import { useEffect, useState, useSyncExternalStore } from 'react';
import { assetLink, type Live } from '@openhiggsfield/studio-core';
import { toast } from '@openhiggsfield/ui';

export const useLive = <T,>(value: Live<T>): T => useSyncExternalStore(value.subscribe, value.get, value.get);

export function useAssetState(id: string | undefined) {
  const [link, setLink] = useState<{ id: string; url?: string }>();
  useEffect(() => {
    if (!id) return;
    let here = true;
    const finish = (url?: string) => { if (here) setLink({id,url}); };
    void assetLink(id).then(finish, () => finish());
    return () => { here = false; };
  }, [id]);
  const current = id && link?.id === id ? link : undefined;
  return {url: current?.url, missing: !!current && !current.url};
}

/** A link to a saved file, or undefined while it is read or unavailable. */
export function useAsset(id: string | undefined) {
  const {url,missing} = useAssetState(id);
  useEffect(() => {
    if (missing) toast('A saved file could not be opened. Check browser storage or add the file again.', {bad:true});
  }, [missing,id]);
  return url;
}

/** Explicit saves must reach storage before acknowledging a vote or changing a profile.
 * Reject stale writes, for example when the same contest is open in another tab. */
export function useStoredValue<T>(key: string, first: T): [T, (next: T) => boolean] {
  const name = 'openhiggsfield.' + key;
  const [saved, setSaved] = useState<{value:T; raw?:string|null}>(() => {
    try {
      const raw = localStorage.getItem(name);
      return {raw, value: raw === null ? first : JSON.parse(raw)};
    } catch { return {value:first}; }
  });
  useEffect(()=>{
    if (saved.raw === undefined) toast('Could not read saved data. Allow browser storage and reload.', {bad:true});
  },[saved.raw]);
  return [saved.value, next => {
    try {
      if (saved.raw === undefined) throw Error();
      if (saved.raw !== localStorage.getItem(name)) {
        toast('The saved data changed in another tab. Reload before trying again.', {bad:true});
        return false;
      }
      const raw = JSON.stringify(next);
      localStorage.setItem(name,raw);
      setSaved({value:next,raw});
      return true;
    } catch {
      toast('Changes were not saved. Allow browser storage or free some space and try again.', {bad:true});
      return false;
    }
  }];
}

/** Remembers a small choice in this browser. */
export function useKept<T>(key: string, first: T): [T, (v: T | ((now: T) => T)) => void] {
  const name = `openhiggsfield.${key}`; const [value, setValue] = useState<T>(() => { try { const saved = localStorage.getItem(name); return saved === null ? first : (JSON.parse(saved) as T); } catch { return first; } });
  return [value, (next) => setValue((now) => { const v = typeof next === 'function' ? (next as (n: T) => T)(now) : next; try { localStorage.setItem(name, JSON.stringify(v)); } catch { /* Not remembered, still works. */ } return v; })];
}
