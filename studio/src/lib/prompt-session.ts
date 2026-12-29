import { handoffKey, START_PARAM } from "@/lib/composer";

type SessionStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type PromptSession = {
  key: string;
  seed: string | null;
  source: string;
  restore: boolean;
};

/** The ordinary editor and prompts brought by links must never replace each other's unsent work. */
export function promptSession(path: string, search: string, navigation?: Pick<PerformanceNavigationTiming, "name" | "type">): PromptSession {
  const params = new URLSearchParams(search);
  const seed = params.get("prompt");
  if (!seed) return { key: "fuobe:draft:" + path, seed: null, source: "", restore: true };
  const source = handoffKey(params);
  // Only a reload of this exact link should resume edits. Never substitute remembered words in a Home start.
  let restore = false;
  if (navigation?.type === "reload" && !params.has(START_PARAM)) {
    try {
      const initial = new URL(navigation.name);
      restore = initial.pathname === path && !initial.searchParams.has(START_PARAM) && handoffKey(initial.searchParams) === source;
    } catch {}
  }
  return { key: "fuobe:draft:linked:" + path, seed, source, restore };
}

/** One edited link per path, separate from the normal tab draft. The session owner guard clears both on sign-out. */
export function loadSessionPrompt(store: SessionStore, session: PromptSession, typed: string) {
  if (!session.restore || (typed && typed !== session.seed)) return;
  const raw = store.getItem(session.key);
  if (session.seed === null) return raw || undefined;
  try {
    const value = raw && JSON.parse(raw);
    if (value?.source === session.source && typeof value.text === "string" && value.text) return value.text as string;
  } catch {}
}

export function saveSessionPrompt(store: SessionStore, session: PromptSession, text: string) {
  if (session.seed === null) {
    if (text) store.setItem(session.key, text);
    else store.removeItem(session.key);
  } else if (text && text !== session.seed) {
    store.setItem(session.key, JSON.stringify({ source: session.source, text }));
  } else {
    // An empty or reset field only deletes edits to this same link.
    try {
      const previous = JSON.parse(store.getItem(session.key) ?? "null");
      if (previous?.source === session.source) store.removeItem(session.key);
    } catch {}
  }
}
