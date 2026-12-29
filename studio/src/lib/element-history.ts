export interface ReferenceSet {
  version: number;
  name: string;
  description: string | null;
  references: string[];
  recordedAt: number;
  permissionAt?: number;
}

export interface ElementHistory {
  version: number;
  aliases: string[];
  previous: ReferenceSet[];
  permissionAt?: number;
}

/** Keep a finite set of recovery points. Older handles remain reserved for drafts. */
export const REFERENCE_HISTORY_LIMIT = 10;
export const sameReferences = (a: string[], b: string[]) => a.length === b.length && a.every((ref, index) => b[index] === ref);

export function nextHistory(
  current: Pick<ReferenceSet, "name" | "description" | "references"> & { handle: string; history?: ElementHistory },
  next: Pick<ReferenceSet, "name" | "description" | "references"> & { handle: string; permission?: boolean },
  now: number,
): ElementHistory {
  const history = current.history ?? { version: 1, aliases: [], previous: [] };
  const changed = !sameReferences(next.references, current.references);
  const permissionAt = !next.references.length ? undefined :
    !changed && history.permissionAt ? history.permissionAt : next.permission ? now : undefined;
  if (!changed && next.name === current.name && next.description === current.description && permissionAt === history.permissionAt) return history;
  const snapshot: ReferenceSet = {
    version: history.version,
    name: current.name,
    references: current.references,
    description: current.description,
    recordedAt: now,
    permissionAt: history.permissionAt,
  };
  const keep = new Map(history.aliases.map(h => [h.toLowerCase(), h]));
  keep.set(current.handle.toLowerCase(), current.handle);
  keep.delete(next.handle.toLowerCase());
  return {
    version: history.version + 1,
    permissionAt,
    aliases: [...keep.values()],
    previous: [snapshot, ...history.previous].slice(0, REFERENCE_HISTORY_LIMIT),
  };
}
