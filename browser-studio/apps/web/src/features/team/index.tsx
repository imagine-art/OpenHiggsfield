import {useEffect, useState} from 'react';
import {Button, LinkButton} from '@openhiggsfield/ui';
import type {PageProps} from '../../features.ts';
import {leave, request, ServiceError, type State, type TeamActions} from './client.ts';
import {Privacy, PersonalLimit} from './privacy.tsx';
import {WorkspaceView} from './workspace.tsx';
import {TeamAccount} from './account.tsx';
import './team.css';

function Setup() {
  return <details className="panel team-setup">
    <summary>Advanced · Set up a team service</summary>
    <p>Ask your administrator to serve the studio over HTTPS and forward <code>/team-api/</code> to the separate team service. Keep the local helper private.</p>
    <p>Use Keycloak with a trusted SAML provider, a confidential client and the <code>identity_provider</code> session note mapped to the ID token. Register the exact callback <code>{location.origin}/team-api/callback</code> on the hosted site.</p>
    <p>On the server, set <code>TEAM_SITE</code>, <code>TEAM_NAME</code>, <code>TEAM_DB</code>, <code>TEAM_OWNER</code>, <code>TEAM_ISSUER</code>, <code>TEAM_CLIENT</code>, <code>TEAM_CLIENT_SECRET</code>, <code>TEAM_SAML_ALIAS</code> and <code>TEAM_STORAGE_BYTES</code>. Then run <code>npm start -w @openhiggsfield/teams</code> on the private server.</p>
    <p>See <code>apps/teams/README.md</code> in the studio installation for directory sync and optional Stripe settings. Keep secrets on the server.</p>
  </details>;
}
function Connection({account,failedSignIn}:{account:boolean;failedSignIn:boolean}) {
  const hosted = location.protocol === 'https:';
  const [team,setTeam] = useState<State>();
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState(failedSignIn?'Could not sign in. Check your verified work address and ask the owner to confirm your membership.':'');
  const [message,setMessage] = useState('');
  const workspace = team && 'who' in team ? team : undefined;
  async function load(signal?:AbortSignal) {
    if (!hosted) return;
    try {
      const response = await request<State>(workspace,'state',undefined,signal);
      if (!signal?.aborted) setTeam(response);
    } catch (e) {
      if (signal?.aborted) return;
      if (workspace && e instanceof ServiceError && e.status===401) {
        setTeam({service:workspace.service,organization:workspace.organization,maxFileSize:workspace.maxFileSize,directorySync:workspace.directorySync});
        setError('Your sign-in changed in another tab. Refresh to review the current account.');
        return;
      }
      setTeam(undefined);
      if (!(e instanceof ServiceError && [200,404].includes(e.status))) setError('The team service could not be reached. Check your connection and try again.');
    }
  }
  useEffect(()=>{
    const controller = new AbortController();
    void load(controller.signal).finally(()=>{if (!controller.signal.aborted) setBusy(false);});
    return ()=>controller.abort();
  },[]);
  async function refresh() {
    setBusy(true); setMessage(''); setError('');
    try { await load(); } finally { setBusy(false); }
  }
  const run:TeamActions['run'] = async (fn,success) => {
    if (busy) return;
    setError(''); setMessage(''); setBusy(true);
    try {
      await fn();
      if (success) setMessage(success);
    } catch (e) {
      setError(e instanceof Error && e.name==='AbortError' ? 'Transfer stopped. Check the workspace for any copy already saved.' :
        e instanceof Error && !(e instanceof TypeError) ? e.message : 'Connection interrupted. Check the result before retrying.');
    } finally {await load(); setBusy(false);}
  };
  useEffect(()=>{
    if (!workspace || busy) return;
    const controller = new AbortController();
    const resume = () => { if (!document.hidden) void load(controller.signal); };
    document.addEventListener('visibilitychange',resume,{signal:controller.signal});
    window.addEventListener('pageshow',resume,{signal:controller.signal});
    return ()=>controller.abort();
  },[workspace,busy]);
  useEffect(()=>{
    if (!workspace?.expiresAt) return;
    const timeout = window.setTimeout(()=>{
      setTeam({service:workspace.service,organization:workspace.organization,maxFileSize:workspace.maxFileSize,directorySync:workspace.directorySync});
      setError('Your team session ended. Sign in again to continue.');
    },Math.max(0,workspace.expiresAt-Date.now()));
    return ()=>window.clearTimeout(timeout);
  },[workspace]);
  return <>
    <header className="team-head">
      <h1>{account?'Account and billing':team?.organization || 'Team workspace'}</h1>
      <p>{account?'Check your sign-in, storage limits and invoices.':'Share editable films and timelines with the people you choose.'}</p>
      {workspace && <div className="team-line"><span>{workspace.who.email}</span>
        <div className="row wrap">
          <Button disabled={busy} onClick={()=>void run(async()=>{await request(workspace,'logout',{});setTeam(undefined);},'Signed out of the team workspace. Your organization may still remember you.')}>Sign out of team</Button>
          {account && <Button disabled={busy} onClick={()=>{
            if (confirm('End your studio sessions on every device? Your organization may still remember you.')) {
              void run(async()=>{await request(workspace,'logout-all',{});setTeam(undefined);},'Signed out of all studio sessions.');
            }
          }}>Sign out on all devices</Button>}
        </div>
      </div>}
      <nav className="row wrap" aria-label="Account">
        <LinkButton href="#/profile">Profile</LinkButton>
        {account?<LinkButton href="#/team">Team workspace</LinkButton>:<LinkButton href="#/team/account">Account and billing</LinkButton>}
        <LinkButton href="#/trust">Privacy and access</LinkButton>
        {hosted && <Button disabled={busy} busy={busy} onClick={()=>void refresh()}>Refresh</Button>}
      </nav>
    </header>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {account && <section className="panel stack">
      <h2>This browser</h2><p>Local projects need no subscription. Your model provider handles its own charges and refunds.</p>
      <PersonalLimit/>
    </section>}
    {workspace ? account ? <TeamAccount key={workspace.who.id} team={workspace} run={run} busy={busy}/> :
      <WorkspaceView key={workspace.who.id} team={workspace} run={run} busy={busy}/> :
      team ? <section className="panel stack">
        <h2>{team.organization}</h2>
        <p>Use your verified work account. Ask your team owner to add you first.</p>
        <p className="small dim">Local projects and imported copies stay in this browser after sign-out. On a shared device, use a separate browser profile for each person.</p>
        <div><Button tone="lime" disabled={busy} onClick={()=>void run(()=>leave(undefined,account?'login?return=account':'login'))}>Sign in with your organization</Button></div>
      </section> : !busy && <>
        <section className="panel stack">
          <h2>Work together on this device</h2>
          <p>Try a private room to review a storyboard or connect steps on a shared canvas. A team service is required for company sign-in, permissions and storage across devices.</p>
          <div className="row wrap"><LinkButton href="#/team-plan" tone="lime">Open team rooms</LinkButton>
            <LinkButton href="#/community/projects">Share a project file</LinkButton></div>
          <p className="small dim">No team service is connected here. Open your organization’s studio address to sign in.</p>
        </section>
        <Setup/>
      </>}
  </>;
}
export default function Team({path,query}:PageProps) {
  return <div className="page team-page">
    {path[0]==='trust'?<Privacy/>:<Connection key={path[0]||'team'} account={path[0]==='account'} failedSignIn={query.get('signin')==='failed'}/>}
  </div>;
}
