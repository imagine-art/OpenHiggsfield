import { LinkButton } from '@openhiggsfield/ui';
import { flows,projects } from '@openhiggsfield/studio-core';
import { useLive } from '../../kit/live.ts';
import { to } from '../../kit/router.ts';

export function Team() {
  const graphs=useLive(flows.items);
  const films=useLive(projects.items);
  return <div className="page page-narrow stack team-guide">
    <h1 className="display page-title">A shared workspace for your team</h1>
    <p className="dim">Edit a canvas or script together in tabs on this device. Save a version to keep a local copy of the work.</p>
    <LinkButton href="#/team">Work together</LinkButton>
    <div className="grid grid-2">
      <section className="panel stack">
        <h2>Canvas</h2>
        <p>Connect boxes and write prompts together. Inputs and generated files stay with the person running each box.</p>
        <LinkButton tone="lime" href="#/canvas/room">Open Live Canvas</LinkButton>
        <p className="dim small">{graphs.length} saved canvases</p>
        {graphs.slice(0,3).map(g=><a key={g.id} href={to('canvas/room',{source:g.id})} style={{overflowWrap:'anywhere'}}><u>Start from {g.name||'Untitled canvas'}</u></a>)}
      </section>
      <section className="panel stack">
        <h2>Cinema</h2>
        <p>Choose a starting script in Write together. Share the title and shot text without sharing media or camera settings.</p>
        <LinkButton tone="lime" href="#/cinema">Open Cinema</LinkButton>
        <p className="dim small">{films.length} saved projects</p>
        {films.slice(0,3).map(p=><a href={to('cinema/'+encodeURIComponent(p.id))} key={p.id} style={{overflowWrap:'anywhere'}}><u>Open {p.title||'Untitled project'}</u></a>)}
      </section>
    </div>
    <section className="panel stack">
      <h2>Control access</h2>
      {typeof SharedWorker==='undefined'?<p>This browser lacks private rooms. Try another browser supporting shared workers. In ordinary rooms anyone with the code can edit.</p>:<>
        <p>Choose <strong>Host private room</strong>. Open Access and paste the code in another tab of the same browser profile. Verify who is joining. Names are self-reported.</p>
        <p>Approve view or edit access per tab. Revoke access to stop future updates. Save a version before ending the room. Closing the host ends the live session.</p>
      </>}
      <p className="dim small">These controls cover the live session. Tabs in this browser profile share saved projects and device storage. Existing copies remain accessible. Use ordinary rooms only with trusted collaborators who can all edit.</p>
      <div className="row wrap"><LinkButton href="#/community/projects">Manage projects</LinkButton><LinkButton href="#/creator-hub/help-center">Help center</LinkButton></div>
    </section>
  </div>;
}
