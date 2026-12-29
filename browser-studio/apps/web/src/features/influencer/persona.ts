/** Type filtering, lock toggling and shuffle adapted from Fuobe (MIT).
 * https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/src/lib/influencer.ts
 * Uses this studio's own trait catalogue, prompts and single choices. See licenses/fuobe.txt. */
import type { ModelSpec } from '@openhiggsfield/contracts';
import { categories, chooseTraits } from './traits.ts';

type Categories = Record<string, { label: string; options: string[] }>;
const person = categories.human;
const shared: Categories = { style:person.style!, place:person.place!, mood:person.mood! };
const animal: Categories = {
  ...categories.animal,
  species: { label: 'Animal', options: ['fox', 'hare', 'otter', 'cat', 'retriever', 'alpaca', ...categories.animal.species!.options] },
  coat: { label: 'Coat colour', options: ['ginger', 'silver', 'chocolate brown', 'black and white', 'sandy'] },
  detail: { label: 'Detail', options: ['a white chest', 'curled whiskers', 'bright eyes', 'one dark ear'] },
  ...shared,
};
export type Kind = 'person' | 'animal';
export interface Persona {
  kind: Kind;
  picks: Record<string, string>;
  locked: string[];
  extra: string;
  portrait?: string;
}

export const looks: { id:string; title:string; cover:string; traits:Record<string,string> }[] = [
  { id: 'natural', title: 'Studio knit', cover: 'headshot', traits: { who: 'woman', hair: 'long red waves', style: 'soft knitwear', face: 'round and soft', mood: 'amused' } },
  { id: 'classic', title: 'Tailored', cover: 'older', traits: { who: 'man', hair: 'short black curls', style: 'sharp tailoring', face: 'square jaw', mood: 'serious' } },
  { id: 'bold', title: 'Silver flash', cover: 'animate', traits: { who: 'woman', hair: 'silver bob', style: 'bright colours', face: 'strong cheekbones', mood: 'confident' } }
];

export function categoriesFor(kind: Kind, portrait?: string) {
  return portrait ? shared : kind === 'person' ? person : animal;
}

export function applyType(state: Persona, kind: Kind, portrait?: string): Persona {
  const fields = categoriesFor(kind, portrait);
  const picks: Record<string,string> = {};
  for (const [key, field] of Object.entries(fields)) {
    const previous = state.picks[key];
    picks[key] = previous && field.options.includes(previous) ? previous : field.options[0]!;
  }
  return { ...state, kind, picks, portrait, locked: state.locked.filter(k => Object.hasOwn(fields,k)) };
}
export function preset(id?: string | null, previous?: Persona) {
  const traits = chooseTraits('human', looks.find(x => x.id === id)?.traits, previous && {
    subject: previous.kind === 'person' ? 'human' : 'animal', values:previous.picks, locked:previous.locked,
  });
  return applyType({ kind:'person', picks:traits.values, locked:traits.locked, extra:previous?.extra ?? '' },
    'person', previous?.kind === 'person' ? previous.portrait : undefined);
}
export function toggleLock(state: Persona, category: string): Persona {
  return { ...state, locked: state.locked.includes(category) ? state.locked.filter(x => x !== category) : [...state.locked, category] };
}
export function shuffleInfluencer(state: Persona, rand = Math.random): Persona {
  const keep = new Set(state.locked);
  const picks = { ...state.picks };
  for (const [id, field] of Object.entries(categoriesFor(state.kind, state.portrait))) {
    if (keep.has(id)) continue;
    const pool = field.options.filter(o => o !== picks[id]);
    if (pool.length) picks[id] = pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]!;
  }
  return { ...state, picks };
}

export function personaPrompt({ picks:t, kind, portrait, extra }: Persona) {
  const subject = portrait ? (kind === 'animal' ? 'Keep the animal in the reference portrait, including its coat, markings and proportions.' : 'Keep the exact face, age, hair, eyes and proportions of the reference portrait.')
    : kind === 'animal' ? 'Expressive fictional ' + t.species + ' with a ' + t.fur + ' ' + t.coat + ' coat, ' + t.markings + ', ' + t.eyes + ' eyes, ' + t.detail + ' and ' + t.accessory + ', standing upright.'
    : 'Fictional ' + t.who + ' ' + t.age + ', ' + t.face + ' face, ' + t.skin + ' skin, ' + t.hair + ', ' + t.eyes + ' eyes.';
  return [subject, 'Wearing ' + t.style + ', ' + t.mood + ' expression, ' + t.place + '.', extra.trim(), 'Photographic portrait, soft daylight, looking at the camera, waist up.'].filter(Boolean).join(' ');
}

export function acceptsPortrait(m: ModelSpec, hasPortrait: boolean) {
  const { start, end, references, video, audio } = m.slots;
  if (m.provider === 'browser-image' || !(m.promptKey || m.partial) || video?.required || audio?.required || end?.required) return false;
  return hasPortrait ? Boolean((start || references || m.partial) && !(start?.required && references?.required)) : !start?.required && !references?.required;
}
