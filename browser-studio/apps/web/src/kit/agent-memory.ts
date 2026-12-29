import { get, update } from 'idb-keyval';
import { live, newId } from '@openhiggsfield/studio-core';

export interface Memory { id: string; text: string }
type MemoryGuard = { current?: string; expired: () => boolean };
const key = 'openhiggsfield.agent.memory.v1';
export const memoryVersion = live(0);
const changed = () => memoryVersion.set(n => n + 1);
const channel = typeof window !== 'undefined' && typeof window.BroadcastChannel !== 'undefined' ? new window.BroadcastChannel(key) : undefined;
if (channel) channel.onmessage = changed;

export async function listMemories(): Promise<Memory[]> {
  return (await get<Memory[]>(key)) ?? [];
}

async function revise(transform: (rows: Memory[]) => Memory[]) {
  await update<Memory[]>(key, rows => transform(rows ?? []));
  channel?.postMessage('changed');
  changed();
}

// Recheck the exact preference that was approved, including changes from another tab
// while the approval dialog was open or the database transaction was queued.
function check(rows: Memory[], id: string | undefined, guard?: MemoryGuard) {
  if (guard && (guard.expired() || rows.find(row => row.id === id)?.text !== guard.current))
    throw Error('This request expired or the preference changed. Review it again.');
}

export async function saveMemory(text: string, id?: string, guard?: MemoryGuard): Promise<Memory> {
  const value = text.trim();
  if (!value || value.length > 500) throw Error('Use a preference of 1–500 characters.');
  const memory = { id: id ?? newId('memory'), text: value };
  await revise(rows => {
    check(rows, id, guard);
    if (id !== undefined) {
      if (!rows.some(row => row.id === id)) throw Error('That preference was removed. Reload the list.');
      return rows.map(row => row.id === id ? memory : row);
    }
    if (rows.length >= 20) throw Error('Remove a preference before adding another. You can keep up to 20.');
    return [...rows, memory];
  });
  return memory;
}

export async function deleteMemory(id: string, guard?: MemoryGuard): Promise<void> {
  await revise(rows => {
    check(rows, id, guard);
    return rows.filter(row => row.id !== id);
  });
}
