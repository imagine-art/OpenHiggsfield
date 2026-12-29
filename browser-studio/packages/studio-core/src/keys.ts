/** Where the user's keys live: this tab only, unless they ask to be remembered. They are never sent anywhere but to the service itself. */
import { live } from './store.ts';
export interface Source { key: string; url: string; on: boolean; remember: boolean; /** Text model for the agent. */ chat?: string }
const NAME = 'openhiggsfield.sources';
type Sources = Record<string, Source>;
const box = (kind: 'local' | 'session') => { try { return kind === 'local' ? globalThis.localStorage : globalThis.sessionStorage; } catch { return undefined; } };
function read(): Sources {
  const all: Sources = {};
  for (const kind of ['local', 'session'] as const) {
    try {
      const storage = box(kind);
      const saved = JSON.parse(storage?.getItem(NAME) ?? '{}') as Sources;
      // Older versions stored an ImagineArt key in the page. Retire that
      // credential without copying it to the runner or carrying it into memory.
      if (Object.hasOwn(saved, 'imagineart')) {
        delete saved.imagineart;
        storage?.setItem(NAME, JSON.stringify(saved));
      }
      for (const [id, s] of Object.entries(saved)) if (s && typeof s === 'object')
        all[id] = {key:String(s.key ?? ''), url:String(s.url ?? ''), on:Boolean(s.on), remember:kind === 'local', ...(s.chat ? {chat:String(s.chat)} : {})};
    } catch { /* Unreadable settings are treated as none. */ }
  }
  return all;
}
export const sources = live<Sources>(read());
export function saveSource(id: string, source: Source | undefined) {
  if (id === 'imagineart' && source) source = { key:'', url:'', remember:false, on:source.on };
  sources.set((now) => { const next = { ...now }; if (source) next[id] = source; else delete next[id]; return next; });
  const split = (remember: boolean) => JSON.stringify(Object.fromEntries(Object.entries(sources.get()).filter(([id, s]) => id !== 'device' && id !== 'imagineart' && s.remember === remember)));
  try { box('local')?.setItem(NAME, split(true)); box('session')?.setItem(NAME, split(false)); } catch { /* Storage is blocked: the key still works until the tab closes. */ }
}
