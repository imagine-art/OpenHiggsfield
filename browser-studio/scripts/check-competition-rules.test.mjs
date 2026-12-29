import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const path = new URL('../apps/runner/pb_hooks/competition-rules.js', import.meta.url);
const module = { exports: {} };
runInNewContext(readFileSync(path, 'utf8'), { module });
const { start, mutate, view } = module.exports;
const person = id => ({ id, email: id + '@example.org', manager: false });
const host = { ...person('organizer'), manager: true };
const creator = person('creator'), mate = person('mate'), judge = person('judge'), outsider = person('visitor');
const config = {
  title: 'One point of light', brief: 'Shoot a night interior', rules:'Use your own work', reward:'A screening',
  category:'contest', jury: judge.email, closes: 20, ends: 30
};
const apply = { action:'submit', agree:true, creator:'Lightbox', statement:'All original.', evidence:'https://example.org/portfolio' };
const file = { id: 'one', media:'entry.png', kind:'image' };
const entry = 'one';
function working(category='contest', team='') {
  const c = start(host, { ...config, category }, 10);
  mutate(c,creator,{ ...apply,team },11,file);
  return c;
}
test('only organizers can host calls with valid deadlines and an independent jury', () => {
  assert.throws(() => start(outsider,config,1));
  assert.throws(() => start(host,{...config, jury:host.email},1));
  assert.throws(() => start(host,{...config, jury:judge.email + ',' + judge.email},1));
  assert.throws(() => start(host,config,20));
  assert.equal(view(working(),outsider,19).phase,'Open');
});
test('each team member agrees independently and only the host reviews eligibility', () => {
  const c=working('contest',mate.email);
  assert.equal(view(c,outsider,12).entries.length,0);
  assert.equal(view(c,mate,12).entries[0].invited,true);
  assert.throws(() => mutate(c,host,{action:'approve',entry},12));
  assert.throws(() => mutate(c,outsider,{action:'join',entry,agree:true},12));
  assert.throws(() => mutate(c,mate,{action:'join',entry,agree:false},12));
  mutate(c,mate,{action:'join',entry,agree:true},13);
  assert.throws(() => mutate(c,mate,apply,14,file));
  assert.throws(() => mutate(c,outsider,{action:'approve',entry},14));
  mutate(c,host,{action:'approve',entry},15);
  assert.equal(view(c,creator,15).entries[0].confirmed,2);
  assert.equal(view(c,judge,15).entries[0].creator,undefined);
  assert.equal(view(c,judge,15).entries[0].contacts,undefined);
  assert.equal(view(c,judge,15).entries[0].statement,undefined);
});
test('a declined invitation cannot block an independent entry', () => {
  const c=working('contest',mate.email);
  mutate(c,mate,{action:'decline',entry},12);
  mutate(c,mate,apply,13,{...file,id:'two'});
  assert.equal(c.entries.length,2);
});
test('a verified voter gets one blind ballot, only for a reviewed entry in the voting interval', () => {
  const c=working();
  const ballot = { action:'vote',entry };
  for(const actor of [judge,host,creator]) assert.throws(() => mutate(c,actor,apply,15,file));
  assert.throws(() => mutate(c,outsider,apply,20,file));
  assert.throws(() => mutate(c,judge,ballot,20));
  mutate(c,host,{ action:'approve',entry },18);
  for(const who of [outsider,creator,host]) assert.throws(() => mutate(c,who,ballot,20));
  assert.throws(() => mutate(c,judge,ballot,19));
  assert.throws(() => mutate(c,judge,ballot,30));
  mutate(c,judge,ballot,20);
  assert.throws(() => mutate(c,judge,ballot,21));
  assert.throws(() => mutate(c,{...judge,id:'other'},ballot,22));
  assert.equal(view(c,judge,21).vote,entry);
  assert.equal(view(c,host,22).jury[0].hasVoted,true);
  assert.equal(view(c,host,29).entries[0].votes,undefined);
  assert.equal(view(c,outsider,30).entries[0].votes,1);
  assert.equal(view(c,outsider,30).entries[0].creator,apply.creator);
  assert.equal(view(c,outsider,30).jury,undefined);
});
test('a contested award needs a top vote, the organizer and a distinct delivery reference', () => {
  const c=working();
  mutate(c,outsider,apply,13,{ ...file,id:'two' });
  for (const id of [entry,'two']) mutate(c,host,{ action:'approve',entry:id },15);
  const award = { action:'award',entry };
  assert.throws(() => mutate(c,host,award,30));
  mutate(c,judge,{ action:'vote',entry },22);
  assert.throws(() => mutate(c,host,award,29));
  assert.throws(() => mutate(c,host,{...award,entry:'two'},30));
  assert.throws(() => mutate(c,outsider,award,30));
  mutate(c,host,award,30);
  assert.throws(() => mutate(c,host,award,31));
  assert.throws(() => mutate(c,host,{ action:'sent',entry },31));
  mutate(c,host,{ action:'sent',entry,note:'voucher-0001' },31);
  assert.equal(view(c,outsider,31).entries[0].receipt,undefined);
  assert.equal(view(c,creator,31).entries[0].receipt,'voucher-0001');
  assert.throws(() => mutate(c,outsider,{ action:'received',entry },32));
  mutate(c,creator,{ action:'received',entry },32);
  assert.equal(view(c,creator,33).entries[0].award,'received');
});
test('grants and earned rewards use reviewed applications with evidence, never public votes', () => {
  for (const type of ['grant','earn']) {
    const c=working(type);
    if(type==='earn') assert.throws(() => mutate(c,outsider,{ ...apply, evidence:'' },14,file));
    assert.throws(() => mutate(c,outsider,{ ...apply, evidence:'javascript:void(0)' },15,file));
    mutate(c,host,{action:'approve',entry},22);
    assert.throws(() => mutate(c,judge,{action:'vote',entry},23));
    mutate(c,host,{action:'award',entry},30);
    assert.equal(view(c,creator,31).entries[0].award,'awarded');
  }
});
test('published grant projects need a current public version and the original creator', () => {
  const c = start(host,{ ...config,category:'grant' },10);
  const candidate = { post:'project', version:'first', user:creator.id, title:'Title', creator:'By Mia' };
  const nomination = { action:'nominate' };
  const award = { action:'award', entry:'project' };
  assert.throws(() => mutate(c,outsider,nomination,12,candidate));
  assert.throws(() => mutate(c,host,nomination,12,{...candidate, user:host.id}));
  mutate(c,host,nomination,12,candidate);
  assert.throws(() => mutate(c,host,nomination,12,candidate));
  assert.throws(() => mutate(c,host,award,30));
  assert.throws(() => mutate(c,host,award,30,{...candidate, version:'revised'}));
  assert.throws(() => mutate(c,host,award,30,{...candidate, user:outsider.id}));
  mutate(c,host,award,30,candidate);
  assert.equal(view(c,creator,31).entries[0].recipient,true);
  assert.equal(view(c,outsider,31).winners[0],'By Mia');
});
test('all judges see the same frozen shortlist and cannot vote while more entries may be admitted', () => {
  const c=working();
  mutate(c,outsider,apply,13,{ ...file,id:'two' });
  mutate(c,host,{ action:'approve', entry },17);
  assert.equal(view(c,judge,21).phase,'Review');
  assert.throws(() => mutate(c,judge,{ action:'vote',entry },22));
  mutate(c,host,{ action:'reject', entry:'two', note:'Missing release' },23);
  assert.equal(view(c,judge,24).phase,'Voting');
  mutate(c,judge,{ action:'vote',entry },25);
  assert.throws(() => mutate(c,host,{ action:'approve', entry:'two' },26));
});
