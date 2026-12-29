import { useState } from 'react';
import { ArrowUpRight, ChevronRight, CircleUserRound, CreditCard, Film, Heart, Images, Languages, Network, PanelsTopLeft, Settings, ShieldCheck, Users } from 'lucide-react';
import { creations } from '@openhiggsfield/studio-core';
import { Button, Field, LinkButton, toast } from '@openhiggsfield/ui';
import { useLive } from '../../kit/live.ts';
import { RequestLimitPanel } from '../../kit/request-limit.tsx';
import { useWork } from '../../kit/work.ts';
import './profile.css';

const actions = [
  { title: 'Creator profile', about: 'Connect your community library', href: '#/community/cloud', Icon: CircleUserRound },
  { title: 'Team workspace', about: 'Share projects and manage access', href: '#/team', Icon: Users },
  { title: 'Team rooms', about: 'Approve collaborators and save versions', href: '#/team-plan', Icon: Users },
  { title: 'Live Canvas', about: 'Start or join a shared graph', href: '#/canvas/room', Icon: Users },
  { title: 'Sources', about: 'Models and connections', href: '#/sources', Icon: Settings },
  { title: 'Languages', about: 'Choose an interface language', href: '#/languages', Icon: Languages }
];

// Canvas and Cinema read this same browser preference when opening a room.
const nameKey = 'openhiggsfield.profile.name';
function savedName() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(nameKey) || 'null');
    return typeof value === 'string' ? value : '';
  } catch { return ''; }
}

export default function Profile() {
  const [name, setName] = useState(savedName);
  const [draft, type] = useState(name);
  const items = useLive(creations.items);
  const work = useWork();
  const counts = [
    { name: 'Library', count: items.length, href: '#/gallery/all', Icon: Images },
    { name: 'Favourites', count: items.filter(c => c.favourite).length, href: '#/gallery/all?show=favourites', Icon: Heart },
    { name: 'Projects', count: work.length, href: '#/community/projects', Icon: PanelsTopLeft }
  ];
  return <div className="page profile-page">
    <header className="profile-intro">
      <div className="profile-monogram" aria-hidden translate="no">{Array.from(name || 'G')[0]!.toUpperCase()}</div>
      <div className="grow"><h1 translate="no" dir="auto">{name || 'Guest'}</h1><p className="dim">Local profile · This browser</p></div>
      <nav className="row wrap" aria-label="Account">
        <LinkButton href="#/team/account"><CreditCard size={16} aria-hidden />Account and billing</LinkButton>
        <LinkButton href="#/trust"><ShieldCheck size={16} aria-hidden />Privacy and access</LinkButton>
      </nav>
    </header>
    <nav className="profile-stats" aria-label="Your work">
      {counts.map(({ name, count, href, Icon }) => <a href={href} key={name}><Icon size={17} /><strong>{count}</strong><span>{name}</span></a>)}
    </nav>
    <form className="panel profile-form" onSubmit={e => {
      e.preventDefault();
      const next = draft.trim();
      try {
        if (next) localStorage.setItem(nameKey, JSON.stringify(next));
        else localStorage.removeItem(nameKey);
      } catch {
        toast('Could not save your name. Allow site storage or free up space and try again.', { bad: true });
        return;
      }
      setName(next);
      type(next);
      toast(next ? 'Display name saved' : 'Guest name restored');
    }}>
      <Field label="Display name">
        <input className="input" maxLength={28} value={draft} placeholder="Guest" onChange={e => type(e.target.value)} />
      </Field>
      <Button tone="lime" type="submit" disabled={draft.trim() === name}>Save</Button>
      <p className="small dim">Canvas and Cinema suggest this name when you enter a room. Clear it and save to go back to Guest.</p>
    </form>
    <div className="panel"><RequestLimitPanel /></div>
    <div className="profile-columns">
      <section><h2>Recent projects</h2>
        {work.length === 0 ? <div className="profile-empty"><Film size={22} /><p>Your films, edits and canvases will appear here.</p>
          <LinkButton href="#/canvas" size="small" tone="white">Start a canvas <ArrowUpRight size={14} /></LinkButton></div> :
          work.slice(0, 5).map(item => <a className="profile-link" key={item.href} href={item.href}>
            {item.kind === 'Canvas' ? <Network size={19} /> : <Film size={19} />}
            <span><strong>{item.name}</strong><small>{item.kind} · {item.about}</small></span><ChevronRight size={15} />
          </a>)}
      </section>
      <section><h2>Workspace</h2>
        {actions.map(({ title, about, href, Icon }) => <a key={href} href={href} className="profile-link">
          <Icon size={19} /><span><strong>{title}</strong><small>{about}</small></span><ChevronRight size={15} />
        </a>)}
      </section>
    </div>
    <p className="dim small">This profile stays in this browser. Export projects before clearing site data.</p>
  </div>;
}
