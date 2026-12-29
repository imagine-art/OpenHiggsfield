import { useSyncExternalStore } from "react";
import { normalizeProject, sampleProject, type Project, type Shot } from "./model.ts";

const KEY = "openhiggsfield.project";

interface State {
  project: Project;
  selectedId: string;
  error: string;
}

const listeners = new Set<() => void>();
let state: State | undefined;

function load(): State {
  let project: Project | undefined;
  let error = "";
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      try {
        project = normalizeProject(JSON.parse(saved));
      } catch {
        localStorage.setItem(`${KEY}.unreadable`, saved);
        error = "The saved project could not be read. A copy was kept in this browser and the sample was opened.";
      }
    }
  } catch {
    error = "This browser blocks storage, so changes will not be saved.";
  }
  project ??= sampleProject();
  return { project, selectedId: project.shots[0]?.id ?? "", error };
}

export function getState(): State {
  return (state ??= load());
}

function set(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

export function updateProject(change: (project: Project) => Project) {
  const current = getState();
  const project = change(current.project);
  let error = "";
  try {
    localStorage.setItem(KEY, JSON.stringify(project));
  } catch {
    error = "Could not save. Browser storage is full or blocked.";
  }
  const selectedId = project.shots.some((s) => s.id === current.selectedId) ? current.selectedId : (project.shots[0]?.id ?? "");
  set({ project, selectedId, error });
}

export function updateShot(id: string, patch: Partial<Shot>) {
  updateProject((p) => ({ ...p, shots: p.shots.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
}

export const selectShot = (selectedId: string) => set({ ...getState(), selectedId });

export function resetStore() {
  state = undefined;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// Keep two open tabs from overwriting each other.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    state = undefined;
    for (const listener of listeners) listener();
  });
}

export function useProject(): Project {
  return useSyncExternalStore(subscribe, () => getState().project);
}
export function useSelectedShot(): Shot | undefined {
  return useSyncExternalStore(subscribe, () => getState().project.shots.find((s) => s.id === getState().selectedId));
}
export function useStoreError(): string {
  return useSyncExternalStore(subscribe, () => getState().error);
}
