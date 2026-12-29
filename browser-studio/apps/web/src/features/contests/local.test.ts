import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { commit, vote, type Contest } from './local.tsx';

it('keeps one local ballot across concurrent tabs and preserves different contests', async () => {
  const c: Contest = { id:'one', brief:'A scene', closes:20, ends:40, entries:[
    { id:'a',name:'A',asset:'assetA',kind:'image' }, { id:'b',name:'B',asset:'assetB',kind:'video' }
  ], ballots:[{ code:'only' }] };
  await commit(list => [...list,c,{ ...c,id:'two' }]);
  const votes = await Promise.allSettled(['a','b'].map(entry =>
    commit(list => list.map(x => x.id === 'one' ? vote(x, 'only', entry, 30) : x))
  ));
  expect(votes.filter(v => v.status === 'fulfilled')).toHaveLength(1);
  const stored = await commit(list => list);
  expect(stored).toHaveLength(2);
  expect(stored[0]!.ballots[0]!.at).toBe(30);
  expect(stored[1]!.ballots[0]!.vote).toBeUndefined();
});
