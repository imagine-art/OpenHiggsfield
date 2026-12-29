import { rate } from '@openhiggsfield/studio-core';
import { createStore, get, update } from 'idb-keyval';

export type Track = 'image' | 'video' | 'code';
export type Pick = 0 | 1 | 'tie' | 'neither';
export const criteria = {
  image: ['Composition', 'Fine detail', 'Light and colour', 'Lettering', 'Match to brief', 'Match to reference'],
  video: ['Motion', 'Camera work', 'Continuity', 'Performance', 'Light and colour', 'Sound', 'Match to brief', 'Match to reference'],
  code: ['Timing', 'Composition', 'Motion', 'Lettering', 'Match to brief'],
} as const;
export type Criterion = typeof criteria[Track][number];
export type Judgments = Partial<Record<Criterion, Pick>>;
export interface Side {
  name: string;
  maker: string;
  key: string;
  asset: string;
  digest: string;
  script?: string;
  waitMs?: number;
  estimateMicros?: number;
}
export interface Round {
  id: string;
  track: Track;
  brief: string;
  sides: [Side, Side];
  origin: 'files' | 'prompt' | 'reference';
  basis?: 'prompt' | 'reference';
  referenceAsset?: string;
  created: number;
  ballot?: { pick: Pick; at: number; note?: string; judgments?: Judgments };
}
export function criteriaFor(round: Round): Criterion[] {
  return criteria[round.track].filter(name => name !== 'Match to reference' ||
    round.origin === 'reference' || round.basis === 'reference');
}
interface Score {
  name: string;
  maker: string;
  kind: Track;
  rating: number;
  wins: number;
  games: number;
}
export interface Journal {
  rounds: Round[];
  legacy: Record<string, Score>;
  season: number;
}
export function initial(): Journal {
  const empty: Journal = { legacy: {}, rounds: [], season: 0 };
  try {
    const older = JSON.parse(localStorage.getItem('openhiggsfield.arena.scores') || '{}');
    if (older && typeof older === 'object') empty.legacy = older;
  } catch { /* A previous installation may not have a local scoreboard. */ }
  return empty;
}
const store = createStore('openhiggsfield-arena', 'ballots');
const recordKey = (track: Track) => 'rounds/' + track;
export const read = async (track: Track) => await get<Journal>(recordKey(track), store) ?? initial();

// Keep the current round and the vote on it in a single transaction. Two tabs
// pressing different choices at the same time can only commit one decision.
export async function change(track: Track, apply: (journal: Journal) => Journal) {
  let result!: Journal;
  await update<Journal>(recordKey(track), old => {
    result = apply(old ?? initial());
    return result;
  }, store);
  return result;
}
export async function fingerprint(blob: Blob) {
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
}
export function existingPair(journal: Journal, a: string, b: string) {
  return journal.rounds.find(r => r.sides.every(side => side.digest === a || side.digest === b));
}
export function insert(journal: Journal, round: Round): Journal {
  const [a, b] = round.sides;
  if (a.key === b.key || !a.key || !b.key) throw Error('Choose two different models.');
  if (a.digest === b.digest || a.asset === b.asset || !a.digest || !b.digest) throw Error('The two results are identical. Try another pair.');
  if (journal.rounds.some(r => r.id === round.id) || existingPair(journal, a.digest, b.digest)) throw Error('You already have this pair. Open it in your history.');
  return { ...journal, rounds: [...journal.rounds, round] };
}
export function cast(journal: Journal, id: string, pick: Pick, at = Date.now(), note = '', judgments: Judgments = {}): Journal {
  const round = journal.rounds.find(row => row.id === id);
  if (!round || at < round.created || ![0, 1, 'tie', 'neither'].includes(pick)) throw Error('Open the pair again and choose a result.');
  if (round.ballot) throw Error('This pair already has your vote.');
  const detail: Judgments = {};
  for (const name of criteriaFor(round)) {
    const choice = judgments[name];
    if (choice !== undefined && [0, 1, 'tie', 'neither'].includes(choice)) detail[name] = choice;
  }
  const ballot = { at, pick, ...(note.trim() && { note: note.trim().slice(0, 1000) }),
    ...(Object.keys(detail).length && { judgments: detail }) };
  return { ...journal, rounds: journal.rounds.map(row => row === round ? { ...row, ballot } : row) };
}
export function undoVote(journal: Journal, id: string, at: number): Journal {
  const round = journal.rounds.find(row => row.id === id);
  if (round?.ballot?.at !== at) throw Error('This vote changed. Check the current result and try again.');
  return { ...journal, rounds: journal.rounds.map(row => row === round ? { ...row, ballot: undefined } : row) };
}
// Keep pending comparisons blind even when someone exports earlier decisions.
export function voteReport(journal: Journal, track: Track) {
  const votes = journal.rounds.flatMap((r, index) => r.ballot ? [{
    id: r.id, brief: r.brief, origin: r.origin, basis: r.basis, created: r.created, ballot: r.ballot,
    currentRanking: index >= journal.season,
    sides: r.sides.map(({ name, maker, key, waitMs, estimateMicros }) => ({ name, maker, key, waitMs, estimateMicros })),
  }] : []);
  return { track, votes, ranking: rankings(journal, track).map(([, score]) => score) };
}
export function rankings(journal: Journal, track: Track, filter?: Round['origin']) {
  const rows = new Map(Object.entries(journal.legacy).filter(([, s]) => !filter && s.kind === track));
  const rounds = journal.rounds.slice(journal.season).filter(r => r.ballot && r.track === track && (!filter || filter === r.origin || filter === r.basis));
  for (const round of rounds.sort((a,b) => a.ballot!.at - b.ballot!.at)) {
    const pick = round.ballot!.pick;
    const score = (s: Side): Score => rows.get(s.key) ?? { name: s.name, maker: s.maker, kind: track, rating: 1000, wins: 0, games: 0 };
    const [a,b] = round.sides;
    const left = score(a), right = score(b);
    const [winner, loser] = pick === 1 ? rate(right.rating, left.rating) : rate(left.rating, right.rating);
    // Draws move each rating halfway between the two possible outcomes.
    const next = pick === 'tie' ? winner - 16 : pick === 1 ? loser : pick === 'neither' ? left.rating : winner;
    rows.set(a.key, { ...left, rating: next, wins: left.wins + Number(pick === 0), games: left.games + 1 });
    rows.set(b.key, { ...right, rating: right.rating + left.rating - next, wins: right.wins + Number(pick === 1), games: right.games + 1 });
  }
  return Array.from(rows.entries()).sort(([, a], [, b]) => b.rating - a.rating || b.games - a.games || a.name.localeCompare(b.name));
}
