import { LinkButton } from '@openhiggsfield/ui';
import type { PageProps } from '../../features.ts';
import { RequestLimit } from '../../kit/request-limit.tsx';
import { Team } from './team.tsx';
import './pricing.css';

// Keep existing bookmarks useful. Only the connected team service knows which
// plans and offers are available to the signed-in organization.
export default function Usage({ path }: PageProps) {
  if (path[0] === 'team') return <Team />;
  return <div className="page page-narrow stack usage-settings">
    <header className="stack">
      <h1>Usage and billing</h1>
      <p className="dim">Manage team storage and control how many requests this tab sends to model providers.</p>
    </header>
    <section className="panel stack">
      <h2>Team storage</h2>
      <p>Sign in on your organization’s studio to check storage limits. If billing is enabled, the owner can review plans and offers, find invoices and request a refund.</p>
      <div className="row wrap">
        <LinkButton href="#/team/account" tone="lime">Account and billing</LinkButton>
        <LinkButton href="#/team-plan">Work together</LinkButton>
      </div>
    </section>
    <section className="panel stack">
      <h2>Provider requests</h2>
      <p>Your model provider handles charges, spending limits and refunds for requests made with your key.</p>
      <RequestLimit />
      <div className="row wrap">
        <LinkButton href="#/gpu">Provider usage and limits</LinkButton>
        <LinkButton href="#/sources">Manage sources</LinkButton>
      </div>
    </section>
    <nav className="row wrap" aria-label="Personal settings">
      <LinkButton href="#/profile">My profile</LinkButton>
      <LinkButton href="#/trust">Privacy and access</LinkButton>
    </nav>
  </div>;
}
