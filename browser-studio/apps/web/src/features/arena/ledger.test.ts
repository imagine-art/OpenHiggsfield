import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { cast, change, fingerprint, initial, insert, rankings, read, type Round, type Track } from './ledger.ts';
import { parseFilm } from './motion.ts';

function pair(track: Track, id: string): Round {
  return { id, track, origin: 'prompt', brief: 'A sunrise', created: 1,
    sides: [
      { name: 'North', key: 'n', maker: '', asset: id + 'n', digest: id + '1' },
      { name: 'South', key: 's', maker: '', asset: id + 's', digest: id + '2' },
    ] };
}
it.each(['video', 'image', 'code'] as const)('serializes competing votes and restores %s rankings', async track => {
  const round = pair(track, track);
  await change(track, old => insert(old, round));
  const votes = await Promise.allSettled(([0, 1] as const).map(p => change(track, old => cast(old, round.id, p))));
  expect(votes.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  const stored = await read(track);
  expect(stored.rounds[0]?.ballot).toBeDefined();
  expect(rankings(stored, track).map(([, s]) => [s.rating, s.wins, s.games])).toEqual([[1016,1,1],[984,0,1]]);
  expect(rankings(stored, track, 'files')).toHaveLength(0);
});
it('prevents duplicate uploads, reversed pairs, invalid ballots, and identical models', async () => {
  const a = pair('video','a');
  const journal = insert(initial(), a);
  expect(await fingerprint(new Blob(['same']))).toEqual(await fingerprint(new Blob(['same'])));
  expect(() => insert(journal, { ...a, id: 'new', sides: [a.sides[1], a.sides[0]] })).toThrow(/already/);
  expect(() => insert(initial(), { ...a, sides: [a.sides[0], a.sides[0]] })).toThrow(/different models/);
  expect(() => cast(journal, 'unknown', 'tie')).toThrow();
  expect(() => cast(journal, a.id, 'tie', 0)).toThrow();
  expect(() => cast(cast(journal, a.id, 'neither'), a.id, 'tie')).toThrow(/already/);
});
it('retains results and separates seasons without losing the record', () => {
  const one = cast(insert(initial(), pair('image','a')), 'a', 0, 10);
  const two = cast(insert(one, pair('image','b')), 'b', 'tie', 20);
  const rows = rankings(two,'image');
  expect(rows[0]?.[1].rating).toBeLessThan(1016);
  expect(rows[0]![1].rating + rows[1]![1].rating).toBeCloseTo(2000);
  expect(rankings({ ...two, season: 2 },'image')).toEqual([]);
  expect(two.rounds).toHaveLength(2);
});
it('accepts bounded declarative animation, discarding undeclared data and refusing scripts', () => {
  const shape = { kind:'circle', size:80, color:'#ff3444', from:[20,30], to:[150,150], url:'invalid' };
  const film = (layers: unknown[]) => JSON.stringify({ background: '#000000', layers });
  expect(parseFilm(film([shape])).layers[0]).not.toHaveProperty('url');
  expect(() => parseFilm(film([{...shape, from:[1,Infinity]}]))).toThrow();
  expect(() => parseFilm(film(Array(51).fill(shape)))).toThrow();
  expect(() => parseFilm(film([{ ...shape, kind:'script' }]))).toThrow();
  expect(() => parseFilm('window.alert(1)')).toThrow();
});
