import type { Project } from '@openhiggsfield/contracts';
import { projects as films } from '@openhiggsfield/studio-core';
import { Button, Field, toast } from '@openhiggsfield/ui';
import { ClientResponseError } from 'pocketbase';
import { useEffect, useRef, useState } from 'react';
import { useCommunityHost } from '../../kit/community-host.ts';
import { useKept } from '../../kit/live.ts';
import { go, useRoute } from '../../kit/router.ts';
import { creditOf } from './credit.ts';
import { privateAddress, projectLinks, sharingClient, type Invitation, type Permission } from './project-links.ts';

function explain(e: unknown) {
  if (e instanceof ClientResponseError) {
    if (e.status === 404 || e.status === 403) return 'This link was revoked or belongs to another account. Check the sharing address and ask the sender for access.';
    if (e.status === 401) return 'Please sign out and request a new code.';
    if (e.status === 400) return 'Check the account details and code. Your team needs to enable email codes and install project links.';
    return 'Could not reach the sharing server. Check the team address and try again.';
  }
  return e instanceof Error ? e.message : 'Could not share this project. Check your connection.';
}

export function PrivateLinks({ projects }: { projects: Project[] }) {
  const { pb, account } = useCommunityHost();
  const team = pb && account ? { client: pb, user: account.id, otp: '' } : undefined;
  return <Invitations key={JSON.stringify([pb?.baseURL, account?.id])} projects={projects} team={team}/>;
}

interface LinkSession { client: ReturnType<typeof sharingClient>; otp: string; user?: string }

function Invitations({ projects, team }: { projects: Project[]; team?: LinkSession }) {
  const { query } = useRoute();
  const [invite, openInvite] = useState(query.get('invite'));
  const [expanded, expand] = useState(!!invite || query.has('links'));
  const [savedAddress, rememberAddress] = useKept('sharing.address', '');
  const [address, setAddress] = useState(savedAddress);
  const [otherLink, paste] = useState('');
  const revision = useRef(0);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [session, setSession] = useState<LinkSession | undefined>(team);
  const [saving, wait] = useState(false);
  const [loading, load] = useState(false);
  const busy = saving || loading;
  const [error, fail] = useState('');
  const [grants, list] = useState<Invitation[]>([]);
  const [incoming, show] = useState<Invitation>();
  const [selected, choose] = useState('');
  const [permission, allow] = useState<Permission>('read');
  const [recipient, change] = useState('');
  const [authorized, authorize] = useState(false);
  const project = projects.find(p => p.id === selected) ?? projects[0];
  const links = session?.user ? projectLinks(session.client) : undefined;
  const preview = incoming?.id === invite ? incoming : undefined;
  useEffect(() => { authorize(false); }, [project, recipient, permission]);
  const refresh = async () => {
      if (!invite || !session?.user) return;
      const request = ++revision.current;
      show(undefined);
      try {
        const record = await projectLinks(session.client).read(invite);
        if (request === revision.current) { show(record); fail(''); }
      } catch (e) {
        if (request === revision.current) { show(undefined); fail(explain(e)); }
      }
  };
  useEffect(() => {
    show(undefined);
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { revision.current++; window.removeEventListener('focus', refresh); };
  }, [invite, session]);
  useEffect(() => {
    if (!expanded || !session?.user) { load(false); return; }
    let active = true;
    load(true);
    void projectLinks(session.client).list().then(items => {
      if (active) list(items);
    }, e => { if (active) fail(explain(e)); }).finally(() => { if (active) load(false); });
    return () => { active = false; };
  }, [session, expanded]);
  async function run(action: () => Promise<void>) {
    wait(true); fail('');
    try { await action(); }
    catch (e) { fail(explain(e)); }
    finally { wait(false); }
  }
  function disconnect(otherTeam = false) {
    revision.current++;
    if (session?.client !== team?.client) session?.client.cancelAllRequests();
    if (!otherTeam) session?.client.authStore.clear();
    setSession(undefined); show(undefined); list([]); setCode(''); change(''); setEmail(''); fail(''); authorize(false);
  }
  return <details className="com-preview" open={expanded} onToggle={e => expand(e.currentTarget.open)}>
    <summary style={{ cursor: 'pointer' }}><strong>{invite ? 'Open a private storyboard' : 'Private project links'}</strong> · Read, remix or revoke</summary>
    <div className="stack" style={{ marginTop: 14 }}>
      <p>Share a snapshot with one team member. Revoking stops future access. Saved copies stay with their owners.</p>
      {!session?.user || !links ? <>
        <p className="dim">Use the same team address as the sender. Sign-in lasts until you leave this page.</p>
        {!session && team && <Button onClick={() => setSession(team)}>Use my community account on {team.client.baseURL}</Button>}
        <details><summary>Set up a team server</summary>
          <p>Ask your administrator to copy the <a download href="./pb_migrations/1798531200_project_shares.js">project link migration</a> into the PocketBase server’s pb_migrations folder and restart it. Enable email codes for users, configure outgoing mail and rate limits, and create an account for each person.</p>
          <p>For an external server, add its HTTPS origin to VITE_STUDIO_ORIGINS before building the studio. You can also serve PocketBase at the studio’s own address under a separate path.</p>
        </details>
        {!session ? <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => {
          const client = sharingClient(address.trim());
          const { otpId } = await client.collection('users').requestOTP(email.trim());
          rememberAddress(client.baseURL); setSession({ client, otp: otpId });
        }); }}>
          <Field label="Team address"><input disabled={busy} className="input" required type="url" placeholder="https://team.example.org" value={address} onChange={e => setAddress(e.target.value)} /></Field>
          <Field label="Team email"><input disabled={busy} className="input" type="email" required value={email} onChange={e => setEmail(e.target.value)} /></Field>
          <Button busy={busy} type="submit">Email me a sign-in code</Button>
        </form> : <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => {
          const { record } = await session.client.collection('users').authWithOTP(session.otp, code.trim());
          if (!record.verified) { session.client.authStore.clear(); throw Error('Verify your email with your team before sharing.'); }
          setCode(''); setSession({ client: session.client, user: record.id, otp: '' });
        }); }}>
          <Field label={'Code sent to your team email if registered at ' + address}><input disabled={busy} required autoComplete="one-time-code" className="input" value={code} onChange={e => setCode(e.target.value)}/></Field>
          <div className="row wrap"><Button busy={busy} type="submit">Sign in</Button><Button disabled={busy} type="button" onClick={() => disconnect()}>Start again</Button></div>
        </form>}
      </> : <>
        <div className="row wrap between"><span>{session.client.baseURL} · Your account ID <strong>{session.user}</strong></span>
          {team?.client === session.client && <Button disabled={busy} onClick={() => disconnect(true)}>Use another team</Button>}
          <Button disabled={busy} onClick={() => disconnect()}>{team?.client === session.client ? 'Sign out of community' : 'Sign out'}</Button></div>
        <div className="row wrap">
          <input className="input grow" placeholder="Paste a private link from another device" aria-label="Private link from another device"
            value={otherLink} onChange={e => paste(e.target.value)} />
          <Button disabled={busy || !otherLink.trim()} onClick={() => void run(async () => {
            const id = new URL(otherLink.trim(), location.href).hash.match(/^#\/community\/projects\?invite=([a-zA-Z0-9]{15})$/)?.[1];
            if (!id) throw Error('Paste the complete private link from your teammate.');
            paste('');
            if (id === invite) await refresh(); else openInvite(id);
          })}>Open link</Button>
        </div>
        {invite && <div className="stack">
          {preview && <>
            <h3>{preview.title} · {preview.permission === 'read' ? 'Read only' : 'Remix allowed'}</h3>
            <p style={{whiteSpace:'pre-wrap', overflowWrap:'anywhere'}}>{preview.summary}</p>
            {preview.permission === 'remix' && <Button busy={busy} tone="lime" onClick={() => void run(async () => {
              const copy = await links.remix(preview.id);
              await films.save(copy); go('cinema/' + copy.id);
            })}>Save a remix in Cinema Studio</Button>}
          </>}
          <Button disabled={busy} onClick={() => void run(refresh)}>Refresh access</Button>
        </div>}
        {project && <>
          <Field label="Storyboard"><select className="input" value={project.id} onChange={e => choose(e.target.value)}>
            {projects.map(p => <option value={p.id} key={p.id}>{p.title || 'Untitled'}</option>)}</select></Field>
          <Field label="Recipient’s account ID"><input className="input" autoComplete="off" value={recipient} onChange={e => change(e.target.value.trim())} /></Field>
          <Field label="Access"><select className="input" value={permission} onChange={e => allow(e.target.value as Permission)}>
            <option value="read">Read shot list only</option><option value="remix">Remix storyboard with cast and camera settings</option></select></Field>
          {permission === 'remix' && creditOf(project.extras.communityCredit) &&
            <p>Included source credit · {creditOf(project.extras.communityCredit)}</p>}
          <label><input type="checkbox" checked={authorized} onChange={e => authorize(e.target.checked)} /> I can share this {permission === 'read' ? 'shot list' : 'storyboard and cast information'} with this person. Media stays private.</label>
          <Button busy={busy} disabled={!authorized || !recipient} tone="lime" onClick={() => void run(async () => {
            const grant = await links.grant(project, recipient, permission);
            list(rows => [grant, ...rows]); authorize(false);
          })}>Create private link</Button>
        </>}
        <div className="row wrap between"><h3>Links you control</h3><Button disabled={busy} onClick={() => void run(async () => list(await links.list()))}>Refresh links</Button></div>
        {grants.map(g => <div className="stack" key={g.id}>
          <strong>{g.title} · {g.recipient} · {g.permission}</strong>
          <div className="row wrap">
            <input className="input grow" readOnly value={privateAddress(g.id)} aria-label={'Private link for ' + g.recipient} onFocus={e => e.target.select()} />
            <Button disabled={busy} onClick={() => void run(async () => {
              try { await navigator.clipboard.writeText(privateAddress(g.id)); toast('Private link copied'); }
              catch { throw Error('Select the link and copy it manually.'); }
            })}>Copy</Button>
            <Button disabled={busy} onClick={() => void run(async () => {
              await links.revoke(g.id); list(rows => rows.filter(r => r.id !== g.id)); if (g.id === invite) { revision.current++; show(undefined); }
            })}>Revoke</Button>
          </div>
        </div>)}
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </details>;
}
