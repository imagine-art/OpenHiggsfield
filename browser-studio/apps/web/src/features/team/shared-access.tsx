import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { Button, LinkButton } from '@openhiggsfield/ui';
import { disconnectCommunity, useCommunityHost } from '../../kit/community-host.ts';
import { useLive } from '../../kit/live.ts';
import { connection, setAccess, type Scope } from '../../kit/mcp.ts';

const permissions: Record<Scope, string> = {
  read: 'read projects', edit: 'edit projects', generate: 'run jobs',
  download: 'download files', memory: 'use saved preferences'
};

export default function SharedAccess() {
  const { pb, account } = useCommunityHost();
  const apps = useLive(connection);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function disconnectApps() {
    if (!apps?.enabled || busy || !window.confirm(
      'Disconnect all apps using this helper? Pending approvals will stop. Already accepted jobs may continue.'
    )) return;
    setBusy(true);
    setError('');
    try {
      await setAccess(apps, false, apps.scopes);
    } catch {
      setError('Could not confirm the change. Open Assistants and check access again.');
    } finally {
      setBusy(false);
    }
  }
  return <section className="panel stack">
    <h2><LockKeyhole aria-hidden/> Shared access</h2>
    <p>Review team permissions and connections. Removing access leaves previously downloaded copies intact.</p>
    <div className="row wrap">
      <LinkButton href="#/team">Team workspace</LinkButton>
      <LinkButton href="#/team/account">Sign-in settings</LinkButton>
    </div>
    <div className="team-border stack">
      <p aria-live="polite"><strong>Community</strong> · {account ? 'Signed in on this tab' :
        pb ? 'Connected, signed out' : 'No community connected'}</p>
      <div className="row wrap">
        <LinkButton href="#/community/cloud">Creator profile</LinkButton>
        {pb && <Button onClick={() => {
          if (window.confirm('Sign out in this tab and forget the community address? Your profile, posts and backups stay with the host.')) {
            disconnectCommunity();
          }
        }}>Disconnect community</Button>}
      </div>
    </div>
    <div className="team-border stack">
      <p aria-live="polite"><strong>Assistant access</strong> · {!apps ? 'No helper connected' :
        !apps.enabled ? 'Disconnected' : apps.scopes.length ?
          apps.scopes.map(scope => permissions[scope]).join(', ') : 'No permissions granted'}</p>
      <div className="row wrap">
        <LinkButton href="#/mcp">Assistants</LinkButton>
        {apps?.enabled && <Button busy={busy} onClick={() => void disconnectApps()}>Disconnect all apps</Button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  </section>;
}
