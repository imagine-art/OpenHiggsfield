import { LinkButton, Segments } from '@openhiggsfield/ui';
import { useState } from 'react';
import type { PageProps } from '../../features.ts';
import { Hosted } from './host.tsx';
import Local from './local.tsx';
import './contests.css';

export { phase, vote, type Contest } from './local.tsx';
const challenge = 'Tell a story in one uninterrupted shot. Show how a railway platform changes when the last train leaves.';

function Challenge() {
  const [tab, set] = useState<'brief'|'rules'|'entries'>('brief');
  return <section className="stack">
    <div className="contest-cover"><div><p>Short film · Example brief</p><h1 className="display">Last train</h1>
      <p>{challenge}</p>
      <div className="row wrap"><LinkButton tone="lime" href="#/contests?example=last-train">Host this challenge</LinkButton>
        <LinkButton href="#/cinema">Create a film</LinkButton></div>
    </div></div>
    <Segments value={tab} label="Challenge" options={[[ 'brief','Brief' ], [ 'rules','Rules' ], [ 'entries','Entries' ]]} onChange={set}/>
    {tab === 'brief' && <div className="stack"><h2>From first shot to final vote</h2>
      <p>Choose a deadline, collect everyone’s clips and give each judge one vote. Credits and scores appear after voting closes.</p></div>}
    {tab === 'rules' && <><h2>Suggested rules</h2><p>Use original footage or clips you have the rights to share. Remove names and credits before submission. Judge the camera work and the story told through movement.</p></>}
    {tab === 'entries' && <><p>This is an example for organizers. Start a contest with this brief or open live calls on your community host.</p>
      <div className="row"><LinkButton href="#/contests/community">Find a contest</LinkButton></div></>}
  </section>;
}
export default function Contests({ path, query }: PageProps) {
  // Both shortcuts resolve to the contests feature. Keep the private organizer
  // at /contests and open shared calls directly when arriving from Community.
  const area = path[0] || (globalThis.location?.hash.split('?')[0] === '#/community/contests' ? 'community' : 'private');
  const id = query.get('event') || undefined;
  const category = area === 'grants' ? 'grant' : area === 'earn' ? 'earn' : 'contest';
  const intro = {
    grant: ['Grants', 'Apply for support with a work sample and follow the decision through delivery.', 'Example application · A short documentary about the night shift, with a one-minute work sample and a three-week production plan.'],
    earn: ['Creator rewards', 'Submit a published project to a campaign and track your reward.', 'Example submission · A stop-motion launch clip with a link to your post and a note explaining your role.'],
    contest: ['Contests', 'Host a private challenge or enter a contest judged by verified community members.', ''],
  }[category];
  return <div className="page stack contest-page">
    {area === 'community' && <nav aria-label="Community">
      <a href="#/community">Community</a><a href="#/community/projects">Projects</a>
      <a href="#/community/contests" aria-current="page">Contests</a><a href="#/community/creators">Creators</a>
      <a href="#/community/generations">Shots</a>
    </nav>}
    <nav aria-label="Challenges">{[
      ['private','On this device','#/contests'],['community','Community contests','#/contests/community'],
      ['grants','Grants','#/grants'],['earn','Rewards','#/earn'],
    ].map(([key,text,href]) => <a key={key} href={href} aria-current={key === area ? 'page' : undefined}>{text}</a>)}</nav>
    {area === 'arena-zero' ? <Challenge/> : <>
      <div className="row between wrap">
        <h1 className="display page-title">{intro[0]}</h1>
        {category === 'contest' && <a className="contest-link" href="#/contests/arena-zero">Try an example brief ↗</a>}
      </div>
      <p className="dim">{intro[1]}</p>
      {category === 'grant' && !id && <div className="contest-cover grant-cover"><div>
        <h2 className="display">Put a project up for review</h2>
        <p>Organizers can select published community work directly. You can also submit a private work sample for an open grant.</p>
        <div className="row"><LinkButton tone="lime" href="#/community/cloud">Share a project</LinkButton></div>
      </div></div>}
      {category !== 'contest' && !id && <p>{intro[2]}</p>}
      {area === 'private' ? <Local key={query.get('example')} example={query.get('example') === 'last-train' ? challenge : ''}/> : <Hosted category={category} id={id}/>}
    </>}
  </div>;
}
