/** @names in a prompt stand for saved people, places and things. */
import type { Element, MediaInput } from '@openhiggsfield/contracts';
import { asset } from '@openhiggsfield/studio-core';
export const handle = (name: string) => name.trim().replace(/\s+/g, '-');
type Named = Element & { aliases?: string[] };
const names = (e: Named) => [e.name, ...(e.aliases ?? [])].map(handle).filter(Boolean);
const pattern = (e: Named) => new RegExp('@(?:' + names(e).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}\\p{N}-])', 'giu');
export const mentioned = (prompt: string, all: Element[]) => all.filter(e => e.name.trim() && pattern(e).test(prompt));
export const nameTaken = (name: string, all: Element[], except?: string) => all.some(e => e.id !== except && names(e).some(n => n.toLowerCase() === handle(name).toLowerCase()));

export function describeElements(prompt: string, used: Element[]) {
  let text = prompt;
  for (const e of used) text = text.replace(pattern(e), () => e.name);
  const about = used.map(e => [e.name, e.about, e.wardrobe && 'wearing ' + e.wardrobe].filter(Boolean).join(', ')).filter(x => x.includes(','));
  return about.length ? text + '\n\n' + about.map(a => a + '.').join(' ') + ' Keep them exactly the same as in the reference pictures.' : text;
}
export async function elementPictures(used: Element[], room: number): Promise<MediaInput[]> {
  const out: MediaInput[] = [];
  for (const e of used) for (const id of e.imageIds.slice(0, used.length > 1 ? 1 : 3)) {
    if (out.length >= room) return out;
    const blob = await asset(id);
    if (blob) out.push({ blob, assetId: id, name: e.name });
  }
  return out;
}
