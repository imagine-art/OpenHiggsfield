import type { StudioElement } from "@/lib/catalog/elements";

/** Resolve whole saved handles, including a character's aliases. A missing entry stays removable. */
export function channelCast(handles: string[], elements: StudioElement[]) {
  const available = elements.filter((e) => e.kind === "character" || e.kind === "location" || e.kind === "prop");
  const byName = new Map(available.map((e) => [e.handle.toLowerCase(), e]));
  for (const e of available) {
    for (const name of e.history?.aliases ?? []) {
      if (!byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), e);
    }
  }
  const selected = new Map<string, StudioElement>();
  const missing: string[] = [];
  const matches = (handle: string) => byName.get(handle.toLowerCase());
  for (const name of handles) {
    const item = matches(name);
    if (item) selected.set(item.id, item);
    else missing.push(name);
  }
  return { available, selected: [...selected.values()], missing, matches };
}
