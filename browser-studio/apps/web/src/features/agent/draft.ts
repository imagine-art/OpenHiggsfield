import { newId, type AgentSettings, type Attachment } from '@openhiggsfield/studio-core';
import { useState } from 'react';

type Draft = { prompt:string; attachments:Attachment[]; skill?:AgentSettings['skill']; repeat:string; start:string; limit:string };
const initial: Draft = { prompt:'', attachments:[], repeat:'once', start:'', limit:'' };
const key = 'openhiggsfield.agent.composer.v1';
const cache = new Map<string, Draft>();
let current = 'first';

// Include unsent chats when the person switches threads before sending the first message.
function restoreDrafts() {
  try {
    current = sessionStorage.getItem(key) || current;
    for (let i = 0; i < sessionStorage.length; i++) {
      const name = sessionStorage.key(i);
      if (name?.startsWith(key) && name !== key) {
        const id = name.slice(key.length);
        if (!cache.has(id)) cache.set(id, read(id));
      }
    }
  } catch { /* Fall back to the drafts already in this page. */ }
  return current;
}
export function draftTitles() {
  const titles = new Map<string, string>();
  for (const [id, item] of cache) {
    const text = item.prompt.trim() || item.skill?.name || item.attachments[0]?.name;
    if (text) titles.set(id, text.slice(0, 120));
  }
  return titles;
}

// Route boundaries remount the whole page. Keep unsent text and file references in this tab only.
function read(thread:string): Draft {
  const last = cache.get(thread);
  if (last) return last;
  try {
    const item = JSON.parse(sessionStorage.getItem(key + thread) ?? 'null');
    if (typeof item?.prompt === 'string' && Array.isArray(item.attachments)) return { ...initial, ...item };
    return initial;
  }
  catch { return initial; }
}
export function writeDraft(thread:string, changes?:Partial<Draft>) {
  const next = changes ? {...read(thread),...changes} : initial;
  if (changes) cache.set(thread,next);
  else cache.delete(thread);
  try {
    if (changes) sessionStorage.setItem(key + thread,JSON.stringify(next));
    else sessionStorage.removeItem(key + thread);
  } catch { /* The tab still owns its in-memory draft. */ }
  return next;
}
export function useComposer() {
  const [thread, pick] = useState(restoreDrafts);
  const [draft, render] = useState(() => read(thread));
  function switchThread(id = newId('chat'), initial?:Partial<Draft>) {
    current = id;
    try { sessionStorage.setItem(key,id); } catch { /* This tab only. */ }
    pick(id);
    render(initial ? writeDraft(id, initial) : read(id));
  }
  return {
    thread, draft, switchThread,
    clearSent: () => {
      // The person may already be editing the next message during the IndexedDB write.
      if (cache.get(thread) === draft) {
        writeDraft(thread);
        if (thread === current) render(initial);
      }
    },
    edit: (changes?:Partial<Draft> | ((current:Draft) => Partial<Draft>)) =>
      render(writeDraft(thread,typeof changes === 'function' ? changes(read(thread)) : changes)),
  };
}
