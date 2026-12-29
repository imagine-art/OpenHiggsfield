import { Button, Field } from '@openhiggsfield/ui';
import type PocketBase from 'pocketbase';
import { useEffect, useState } from 'react';
import { accept, localTime, type Competition, type Entry } from './hosted.ts';

export type Act = (action: string, payload?: Record<string,unknown>, file?: File) => Promise<void>;
interface EventProps { event: Competition; act: Act; busy: boolean }

const pledge = 'I meet the eligibility rules, own the work or have permission to use it, and agree to share it with the community after approval.';
export function Apply({ event, act, busy }: EventProps) {
  const [agree, confirm] = useState(false);
  return <form className="panel stack" onSubmit={e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get('file');
    if (file instanceof File) void act('submit', { creator: form.get('creator'), team: form.get('team'), statement: form.get('statement'), evidence: form.get('evidence'), agree }, file);
  }}>
    <h3>{event.category === 'contest' ? 'Submit your entry' : 'Apply'}</h3>
    <p>One entry per person. Once submitted, the file and team are locked. Approved work is visible to verified members. Your credit appears when results open.</p>
    <Field label="Name or team credit"><input className="input" name="creator" required maxLength={80} placeholder="South Pier Collective" /></Field>
    <Field label="Teammate emails (up to three, optional)"><input className="input" name="team" maxLength={800} placeholder="Separate addresses with commas" /></Field>
    <p className="small dim">The organizer sees your contact details. Share the page link with teammates so each can accept with a verified account before entries close.</p>
    <Field label="Tell the organizer about your project"><textarea rows={4} className="input" name="statement" maxLength={1200} required placeholder="What did you make, how did you make it, and why does it fit?" /></Field>
    <Field label={event.category === 'earn' ? 'Link to your published work' : 'Link to supporting work (optional)'}><input className="input" name="evidence" type="url" pattern="https://.+" maxLength={1024} required={event.category === 'earn'} placeholder="https://" /></Field>
    <Field label="Picture or clip · up to 64 MB"><input type="file" className="input" name="file" accept={accept} required /></Field>
    <label className="contest-check"><input type="checkbox" required checked={agree} onChange={e => confirm(e.target.checked)} />{pledge}</label>
    <Button type="submit" tone="lime" disabled={!agree || busy}>Send for review</Button>
  </form>;
}

function Media({ pb, row, token }: { pb: PocketBase; row: Entry; token?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [token]);
  if (row.post) return <a href={'#/community/projects/' + encodeURIComponent(row.post)}>Open published project ↗</a>;
  if (row.invited) return <p>Accept to open the team’s private entry.</p>;
  if (!token || failed) return <p className="dim">Refresh the page to reload access to this entry.</p>;
  const src = pb.files.getURL({ collectionName:'studio_entries', id: row.id }, row.media, { token });
  return row.kind === 'image' ? <img src={src} alt="Submitted artwork" loading="lazy" onError={() => setFailed(true)}/> :
    <video src={src} preload="metadata" controls playsInline onError={() => setFailed(true)}/>;
}

const labels = { pending: 'Awaiting review', approved: 'Approved', declined: 'Declined', awarded: 'Awarded', sent: 'Delivery recorded', received: 'Received' };
interface CardProps extends EventProps { index: number; row: Entry; token?: string; pb: PocketBase }
export function EntryCard({ index, row, event, pb, act, busy, token }: CardProps) {
  const [agree, confirm] = useState(false);
  const [note, write] = useState('');
  const call = (action: string) => void act(action, { entry: row.id, agree, note });
  const mayVote = event.judge && event.phase === 'Voting' && !event.vote && row.state === 'approved';
  const review = event.owner && row.state === 'pending' && event.phase !== 'Results';
  return <article className="panel stack contest-entry">
    <Media pb={pb} row={row} token={token} />
    <div className="row wrap between"><h3>{row.creator || 'Entry ' + (index+1)}</h3>
      <strong>{row.state === 'pending' && event.phase === 'Results' ? 'Review expired' : labels[row.award || row.state]}</strong></div>
    {row.invited && row.state === 'pending' && event.phase === 'Open' && <>
      <label className="contest-check"><input type="checkbox" checked={agree} onChange={e => confirm(e.target.checked)} />{pledge}</label>
      <div className="row wrap"><Button disabled={!agree || busy} onClick={() => call('join')}>Join team</Button>
        <Button tone="plain" disabled={busy} onClick={() => call('decline')}>Decline invitation</Button></div>
    </>}
    {row.statement && <p>{row.statement}</p>}
    {row.submitted && <p className="small dim">{localTime(row.submitted)} · {row.confirmed} of {row.teamSize} confirmed</p>}
    {row.evidence?.startsWith('https://') && <a href={row.evidence} target="_blank" rel="noreferrer noopener">View supporting work ↗</a>}
    {row.contacts && <details><summary>Team contacts</summary>{row.contacts.map(c => <p key={c.email}>{c.email} · {c.accepted ? 'Confirmed' : 'Invited'}</p>)}</details>}
    {row.feedback && <p>Organizer feedback · {row.feedback}</p>}
    {review && <>
      <Field label="Feedback (required to decline)"><textarea className="input" maxLength={500} value={note} onChange={e => write(e.target.value)} /></Field>
      <div className="row wrap">
        <Button tone="lime" disabled={busy || row.teamSize !== row.confirmed} onClick={() => call('approve')}>Approve entry</Button>
        <Button disabled={busy || !note.trim()} onClick={() => call('reject')}>Decline entry</Button>
      </div>
    </>}
    {mayVote && <Button disabled={busy} onClick={() => {
      if (window.confirm('This is your only vote and cannot be changed. Choose entry ' + (index+1) + '?')) call('vote');
    }}>Vote for this entry</Button>}
    {row.id === event.vote && <strong>Your vote</strong>}
    {row.votes !== undefined && event.category === 'contest' && <p>{row.votes} verified {row.votes === 1 ? 'vote' : 'votes'}</p>}
    {row.canAward && <Button disabled={busy} tone="lime" onClick={() => {
      if (window.confirm('Finalize this award for ' + row.creator + '? This records the award only. You arrange delivery separately.')) call('award');
    }}>Confirm award</Button>}
    {event.owner && row.award === 'awarded' && <>
      <p>Arrange delivery separately, then record its reference. Keep banking and payment details private.</p>
      <Field label="Delivery reference"><input className="input" maxLength={150} value={note} onChange={e => write(e.target.value)} /></Field>
      <Button disabled={busy || !note.trim()} onClick={() => call('sent')}>Record delivery</Button>
    </>}
    {row.receipt && <p>Delivery reference · {row.receipt}</p>}
    {row.recipient && row.award === 'sent' && <Button disabled={busy} onClick={() => call('received')}>Confirm I received the award</Button>}
  </article>;
}
