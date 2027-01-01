import type { AiUse, Creation } from '@openhiggsfield/contracts';

/** Files with these marks were brought in, edited or spoken without an AI model, unless the tool says otherwise. */
const PLAIN = new Set(['on-device', 'upload', 'computer-voice']);

/**
 * How AI was used in a file, as far as the library knows. Undefined means there is no record of AI, which is not
 * proof that none was used. A choice the user saved always wins.
 */
export function aiUse(item: Creation, find: (id: string) => Creation | undefined, seen: ReadonlySet<string> = new Set()): AiUse | undefined {
  if (item.ai) return item.ai;
  if (item.from === 'upload' || seen.has(item.id)) return undefined;
  const path = new Set(seen).add(item.id);
  const sources = (item.sourceIds ?? []).flatMap(id => find(id) ?? []);
  const uses = sources.map(source => aiUse(source, find, path));
  if (item.provider && !PLAIN.has(item.provider)) {
    // A model that changed a photo or a clip edited it. From words or from other AI files, it made the whole thing.
    const real = sources.some((source, i) => source.kind !== 'audio' && uses[i] !== 'generated');
    return real ? 'edited' : 'generated';
  }
  return uses.some(use => use === 'generated' || use === 'edited') ? 'edited' : undefined;
}
