import { lazy, Suspense, useEffect, useState } from 'react';
import { HardDrive, KeyRound, ShieldCheck } from 'lucide-react';
import { sources } from '@openhiggsfield/studio-core';
import { providerById } from '@openhiggsfield/providers';
import { Button, Field, LinkButton } from '@openhiggsfield/ui';
import { useLive } from '../../kit/live.ts';
import { disconnect } from '../../kit/studio.ts';
import { RequestLimitPanel } from '../../kit/request-limit.tsx';
import { save } from '../../kit/media.ts';
import { bytes, secureLink } from './client.ts';

const SharedAccess = lazy(() => import('./shared-access.tsx'));
const accountRequests = ['Payment or account', 'Get a copy of my data', 'Correct my data', 'Delete my account or data'];
const concerns = [
  {title:'Abuse or harassment', about:'Open the post in your community and select Report to reach its moderators. You can also prepare a private note below.'},
  {title:'Image shared without permission', about:'Send the post address to the host and ask for removal. Leave the image itself out of the report.'},
  {title:'Payment or account', about:'For an unexpected charge, check the invoice and contact the service that issued it. Leave out card and bank details.'},
  {title:'Security issue', about:'Describe the feature and what went wrong. Leave out private data, passwords and keys.'}
];
function Concerns() {
  const [which,select] = useState(0);
  const [request,choose] = useState(accountRequests[0]!);
  const [note,write] = useState('');
  const concern = concerns[which]!;
  const subject = which === 2 ? request : concern.title;
  const personalData = which === 2 && request !== accountRequests[0];
  const contact = secureLink(import.meta.env.VITE_TEAM_REPORT_URL);
  return <section className="panel stack" aria-labelledby="concern-title">
    <h2 id="concern-title">Report a concern</h2>
    <div className="row wrap">{concerns.map((item,i)=>
      <Button size="small" key={item.title} tone={i === which ? 'white':'soft'} aria-pressed={i === which}
        onClick={()=>select(i)}>{item.title}</Button>)}</div>
    {which === 2 && <Field label="What do you need?">
      <select className="input" value={request} onChange={event=>choose(event.target.value)}>
        {accountRequests.map(option=><option key={option} value={option}>{option}</option>)}
      </select>
    </Field>}
    <p>{personalData ?
      'Describe the account or records involved. Send your request to the organization or community that holds them. Keep passwords, identity documents and payment details out of the note.' :
      concern.about}</p>
    <Field label="Private note"><textarea className="input" rows={3} value={note} maxLength={3000} onChange={event=>write(event.target.value)}
      placeholder={personalData ? 'Which records should the host review?' : 'Describe the issue and include the post address if needed.'}/></Field>
    <p className="small dim">This note stays here until you leave. Download a copy to send privately to the site operator. Downloading sends nothing.</p>
    <div className="row wrap">
      <Button disabled={!note.trim()} onClick={()=>save(new Blob([subject,'\n\n',note.trim()],{type:'text/plain'}),'private-report.txt')}>Download private note</Button>
      {note && <Button onClick={()=>write('')}>Clear note</Button>}
      {personalData ? <LinkButton href="#/creator-hub/help-center/account/privacy">Privacy and deletion</LinkButton> :
        which === 2 ? <LinkButton href="#/team/account">Review invoices</LinkButton> :
        which < 2 && <LinkButton href="#/community">Open community</LinkButton>}
      {contact && <LinkButton href={contact}>Contact site operator</LinkButton>}
    </div>
  </section>;
}

export function PersonalLimit() {
  return <div className="stack team-border">
    <RequestLimitPanel/>
    <div className="team-line">
      <p className="small dim">Connected services bill you directly. Review your per-model estimates in GPU.</p>
      <LinkButton href="#/gpu">Manage limits</LinkButton>
    </div>
  </div>;
}

export function Privacy() {
  const connections = useLive(sources);
  const saved = Object.entries(connections).filter(([id])=>id !== 'device');
  const [storage,setStorage] = useState<StorageEstimate>();
  const [notice,setNotice] = useState('');
  useEffect(() => {void navigator.storage?.estimate?.()
    .then(setStorage).catch(()=>setNotice('This browser does not say how much space the studio uses.'));},[]);
  return <>
    <header className="team-head">
      <ShieldCheck aria-hidden size={34}/><h1>Privacy and access</h1>
      <p>Check access to your work, report a concern and control saved connections.</p>
      <div className="row wrap"><LinkButton href="#/sources" tone="lime">Review sources</LinkButton>
        <LinkButton href="#/profile">My profile</LinkButton></div>
    </header>
    <Concerns/>
    <div className="team-pair">
      <section className="panel stack">
        <h2><HardDrive aria-hidden/> On this device</h2>
        <p>Local projects, generated files and edits stay in this browser unless you share a copy or send them to a service.</p>
        {storage?.usage !== undefined && <p><strong>{bytes(storage.usage)}</strong> used by this site{storage.quota ? ' of about ' + bytes(storage.quota) : ''}</p>}
        {storage?.usage !== undefined && !!storage.quota && <meter aria-label="Storage on this device" max={storage.quota} value={storage.usage} />}
        <p className="dim">Download projects before clearing site data. To remove a library file permanently, empty it from Trash.</p>
        <div className="row wrap"><LinkButton href="#/community/projects">My projects</LinkButton><LinkButton href="#/gallery/all">Library</LinkButton></div>
      </section>
      <Suspense fallback={<p role="status">Reading connection settings…</p>}><SharedAccess/></Suspense>
    </div>
    <section className="panel stack">
      <h2><KeyRound aria-hidden/> Saved sources</h2>
      {saved.length ? <>
        <p className="dim">Forgetting a source removes its settings here. To revoke the key everywhere, remove it at the provider too.</p>
        {saved.map(([id,s]) => {
          const name = providerById(id)?.name || id;
          return <div key={id} className="team-line">
            <div><strong>{name}</strong><p className="dim">{s.remember ? 'Saved in this browser' : 'This tab only'} · {s.on ? 'Enabled' : 'Off'}</p></div>
            <Button onClick={()=>{
              if (!window.confirm('Forget ' + name + ' on this device? You will need to reconnect it before using it here.')) return;
              disconnect(id);
              setNotice(name + ' disconnected. Close other studio tabs to clear their in-memory settings.');
            }}>Forget {name}</Button>
          </div>;
        })}
      </> : <p className="dim">No saved model sources in this tab.</p>}
      {notice && <p role="status">{notice}</p>}
      <PersonalLimit/>
    </section>
    <section className="panel stack">
      <h2>Before sharing</h2>
      <p>Use media and voices you have permission to share. A model provider can apply its own content checks. Check the result yourself before posting it.</p>
      <div className="row wrap">
        <LinkButton href="#/creator-hub/help-center/account/rights">Rights and permissions</LinkButton>
        <LinkButton href="#/creator-hub/help-center/account/privacy">Privacy and deletion</LinkButton>
        <LinkButton href="#/team/account">Account and billing</LinkButton>
      </div>
    </section>
  </>;
}
