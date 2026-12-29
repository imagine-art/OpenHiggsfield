// Loaded by PocketBase in the handler, using the authenticated user and server clock.
// No handler reads an email, role, tally, or timestamp supplied as identity by a client.
function check(ok, message) {
  if (!ok) throw new Error('Competition: ' + message);
}
function text(value, max, required) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  check(trimmed.length <= max && (!required || trimmed), 'Complete the required fields within the indicated limits.');
  return trimmed;
}
function people(value, limit) {
  const emails = text(value, 20000).toLowerCase().split(/[\s,;]+/).filter(Boolean);
  check(emails.length <= limit && emails.every((email, i) => email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && emails.indexOf(email) === i),
    'Use different email addresses and stay within the team or jury size.');
  return emails;
}
function start(actor, input, now) {
  check(actor.manager, 'Only a community organizer can start a call.');
  const category = input.category;
  check(['contest','grant','earn'].includes(category), 'Choose a type of call.');
  const closes = input.closes, ends = input.ends;
  check(Number.isSafeInteger(closes) && Number.isSafeInteger(ends) && now < closes && closes < ends && ends <= 8640000000000000,
    'Choose two future deadlines in order.');
  const jury = category === 'contest' ? people(input.jury, 100) : [];
  check(category !== 'contest' || (jury.length && !jury.includes(actor.email)), 'Invite at least one judge other than yourself.');
  return {
    category, title: text(input.title, 100, true), brief: text(input.brief, 2500, true), rules: text(input.rules, 1800, true),
    reward: text(input.reward, 240, true), owner: actor.id, hostEmail: actor.email, opens: now, closes, ends, jury, entries: [], votes: [], decisions: []
  };
}
function phase(c, now) {
  if (now < c.closes) return 'Open';
  if (now >= c.ends) return 'Results';
  if (c.category !== 'contest' || c.entries.some(r => r.state === 'pending')) return 'Review';
  return 'Voting';
}
function member(c, actor) {
  return c.entries.find(entry => entry.team.some(m => m.id === actor.id || (!m.id && m.email === actor.email)));
}
function total(c, id) {
  return c.votes.filter(v => v.entry === id).length;
}
function leader(c, id) {
  const count = total(c, id);
  return count > 0 && !c.entries.some(e => e.state === 'approved' && total(c, e.id) > count);
}
function mutate(c, actor, input, now, file) {
  const owner = c.owner === actor.id && actor.manager;
  const judge = c.jury.includes(actor.email);
  const action = input.action;
  const stage = phase(c, now);
  const mine = member(c, actor);
  if (action === 'nominate') {
    check(owner && c.category === 'grant' && stage !== 'Results', 'Only the grant organizer can select a published project during review.');
    check(file && file.user && file.user !== actor.id && file.post && file.title, 'Choose another creator’s published project.');
    check(c.entries.length < 250 && !c.entries.some(r => r.post === file.post || r.team.some(m => m.id === file.user)),
      'Choose a creator who has no entry in this round.');
    c.entries.push({
      id: file.post, post: file.post, version: file.version, creator: file.creator, statement: file.title,
      team: [{ id: file.user }], submitted: now, state: 'approved'
    });
    c.decisions.push({ action, entry: file.post, user: actor.id, at: now });
    return;
  }
  if (action === 'submit') {
    check(stage === 'Open', 'The entry deadline has passed.');
    check(actor.id !== c.owner && !judge && !mine, 'Organizers, judges and existing entrants cannot submit.');
    check(c.entries.length < 250 && file, 'This call needs one file and accepts up to 250 entries.');
    check(input.agree === true, 'Read and confirm your eligibility and rights.');
    const others = people(input.team, 3);
    check(others.every(email => email !== actor.email && email !== c.hostEmail && !c.jury.includes(email) &&
      !c.entries.some(e => e.team.some(m => m.email === email))),
      'Each teammate may join one entry and must be independent of the jury.');
    const evidence = text(input.evidence, 1024, c.category === 'earn');
    check(!evidence || /^https:\/\/[a-z0-9.-]+(?:[/?#]|$)/i.test(evidence), 'Supply a secure public link to the work.');
    const entry = {
      id: file.id, media: file.media, kind: file.kind, creator: text(input.creator, 80, true),
      team: [{ id: actor.id, email: actor.email, accepted: now }].concat(others.map(email => ({ email }))),
      evidence, statement: text(input.statement, 1200, true), submitted: now, state: 'pending'
    };
    c.entries.push(entry);
    return;
  }
  const entry = c.entries.find(r => r.id === input.entry);
  check(entry, 'Choose an existing entry.');
  if (action === 'decline') {
    check(stage === 'Open' && entry.state === 'pending' && entry.team.some(m => m.email === actor.email && !m.id),
      'This invitation is unavailable.');
    entry.team = entry.team.filter(m => m.id || m.email !== actor.email);
    return;
  }
  if (action === 'join') {
    const seat = entry.team.find(m => m.email === actor.email && !m.id);
    check(seat && mine === entry && !judge && actor.id !== c.owner && stage === 'Open' && entry.state === 'pending' && input.agree === true,
      'This invitation is unavailable. Check the deadline and confirm eligibility.');
    check(!c.entries.some(r => r.team.some(m => m.id === actor.id)), 'You have joined an entry already.');
    seat.id = actor.id;
    seat.accepted = now;
    return;
  }
  if (action === 'vote') {
    check(stage === 'Voting' && judge && !mine && actor.id !== c.owner && entry.state === 'approved', 'This ballot is unavailable.');
    check(!c.votes.some(v => v.judge === actor.id || v.email === actor.email), 'Your ballot is already recorded.');
    c.votes.push({ judge: actor.id, email: actor.email, entry: entry.id, at: now });
    return;
  }
  if (action === 'received') {
    check(entry.team[0].id === actor.id && entry.award === 'sent', 'Only the recipient can confirm delivery.');
    entry.award = 'received';
  } else {
    check(owner, 'Only the organizer can make this decision.');
    if (action === 'approve' || action === 'reject') {
      check(stage !== 'Results' && entry.state === 'pending', 'Review has closed or the decision is already recorded.');
      if (action === 'approve') check(entry.team.every(m => m.id), 'Every member must accept before approval.');
      entry.feedback = text(input.note, 500, action === 'reject');
      entry.state = action === 'approve' ? 'approved' : 'declined';
    } else if (action === 'award') {
      check(stage === 'Results' && entry.state === 'approved' && !entry.award, 'Choose a reviewed entry after the deadline.');
      if (entry.post) check(file && file.post === entry.post && file.user === entry.team[0].id && file.version === entry.version,
        'This project changed or was withdrawn. Review the current version in a new grant round.');
      if (c.category === 'contest') {
        check(leader(c, entry.id) && !c.entries.some(e => e.award), 'Choose one top entry with a verified vote.');
      }
      entry.award = 'awarded';
    } else if (action === 'sent') {
      check(entry.award === 'awarded', 'Award the entry before recording delivery.');
      const receipt = text(input.note, 150, true);
      check(!c.entries.some(r => r !== entry && r.receipt === receipt), 'This delivery reference has already been used.');
      entry.receipt = receipt;
      entry.award = 'sent';
    } else check(false, 'Choose a supported action.');
  }
  c.decisions.push({ action, entry: entry.id, user: actor.id, at: now });
}
function summary(c, actor, now) {
  return {
    title: c.title, category: c.category, brief: c.brief, rules: c.rules, reward: c.reward, opens: c.opens, closes: c.closes, ends: c.ends,
    phase: phase(c, now), owner: c.owner === actor.id && actor.manager, judge: c.jury.includes(actor.email),
    mine: !!member(c, actor), count: c.entries.filter(e => e.state === 'approved').length,
    winners: c.entries.filter(e => !!e.award).map(e => e.creator)
  };
}
function view(c, actor, now) {
  const out = summary(c, actor, now);
  const results = out.phase === 'Results';
  const vote = c.votes.find(v => v.judge === actor.id || v.email === actor.email);
  out.vote = vote ? vote.entry : '';
  out.seats = c.jury.length;
  if (out.owner) {
    out.jury = c.jury.map(email => ({ email, hasVoted: c.votes.some(v => v.email === email) }));
    out.history = c.decisions;
  }
  out.entries = [];
  for (const r of c.entries) {
    const invited = r.team.some(m => m.email === actor.email && !m.id);
    const joined = r.team.some(m => m.id === actor.id);
    const recipient = r.team[0].id === actor.id;
    const admitted = r.state === 'approved';
    if (!admitted && !out.owner && !joined && !invited) continue;
    const row = {
      id: r.id, state: r.state, media: r.media, kind: r.kind, post: r.post, invited, joined, recipient,
      teamSize: r.team.length, confirmed: r.team.filter(m => m.id).length
    };
    if (out.owner || joined || invited || (results && admitted)) row.creator = r.creator;
    if (out.owner || joined) {
      row.statement = r.statement;
      row.evidence = r.evidence;
      row.feedback = r.feedback;
      row.submitted = r.submitted;
    }
    if (out.owner || recipient) {
      if (!r.post) row.contacts = r.team.map(m => ({ email: m.email, accepted: m.accepted }));
      row.receipt = r.receipt;
    }
    if (results && admitted) {
      row.votes = total(c, r.id);
      row.award = r.award;
      row.canAward = out.owner && !r.award && (c.category !== 'contest' || (leader(c, r.id) && !c.entries.some(e => e.award)));
    }
    out.entries.push(row);
  }
  return out;
}
module.exports = { start, mutate, summary, view };
