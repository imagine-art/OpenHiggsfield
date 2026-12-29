import { useEffect, useRef, useState } from 'react';
import { Download, FilePlus2, FolderClosed, Users } from 'lucide-react';
import { edits, exportBundle, exportEditBundle, projects, readBundle, readEditBundle } from '@openhiggsfield/studio-core';
import { Button, Field, LinkButton } from '@openhiggsfield/ui';
import { useLive } from '../../kit/live.ts';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { clock, save } from '../../kit/media.ts';
import { go } from '../../kit/router.ts';
import { bytes, request, type SharedProject, type Space, type TeamActions, type Workspace } from './client.ts';
import { ActivityLog, GroupForm, Limits, UsageReport } from './management.tsx';

type Props = TeamActions & {team:Workspace};
type SpaceProps = Props & {space:Space};
const unit = 1024 * 1024;

function SpaceForm({team,space,run,busy,onSave}:{space?:Space;onSave:(id:string)=>void} & Props) {
  return <form className="team-line" onSubmit={event=>{
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async()=>{
      const result = await request<{id:string}>(team,'space',{space:space?.id,name:data.get('name'),bytes:Math.round(Number(data.get('limit'))*unit)});
      if (!space) form.reset();
      onSave(result.id);
    },space ? 'Workspace settings saved.' : 'Workspace created.');
  }}>
    <Field label="Workspace name"><input name="name" className="input" maxLength={120} defaultValue={space?.name} required placeholder="Spring film" /></Field>
    <Field label="Storage limit in MiB"><input name="limit" className="input" type="number" min="1" required placeholder="500" defaultValue={space && space.bytes/unit}/></Field>
    <Button type="submit" disabled={busy} tone={space ? 'soft':'lime'}>{space ? 'Save settings':'Create workspace'}</Button>
  </form>;
}

function Access({team,space,run,busy}:SpaceProps) {
  const members = (team.directory || []).filter(x=>x.id !== team.who.id);
  const grant = (target:string, role:string) => run(async()=>{await request(team,'grant',{space:space.id,target,role});},'Access updated.');
  if (!team.who.owner) return <section className="panel stack">
    <h2><Users size={20}/> Direct access to {space.name}</h2>
    <p>Give a member a role using their work address. The owner manages groups, other admins and limits. Removing a direct role leaves group access in place.</p>
    <form className="team-line" onSubmit={event=>{
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      void run(async()=>{
        await request(team,'grant',{space:space.id,email:data.get('email'),role:data.get('role')});
        form.reset();
      },'Access granted.');
    }}>
      <Field label="Member’s work email"><input className="input" name="email" type="email" maxLength={254} required/></Field>
      <Field label="Workspace role"><select className="input" name="role">
        <option value="viewer">Viewer</option><option value="editor">Editor</option>
      </select></Field>
      <Button type="submit" disabled={busy}>Grant access</Button>
    </form>
    {space.direct?.map(member=><div key={member.id} className="team-line">
      <strong>{member.name}{!member.active && ' · Suspended'}</strong>
      <select className="input" aria-label={'Role for '+member.name} disabled={busy} value={member.role}
        onChange={event=>void grant(member.id,event.target.value)}>
        <option value="remove">Remove direct access</option><option value="viewer">Viewer</option><option value="editor">Editor</option>
      </select>
    </div>)}
  </section>;
  return <section className="panel stack">
    <h2><Users size={20}/> {space.archived?'Access after restoring':'Who can open this workspace'}</h2>
    <p className="dim">Viewers can download copies. Editors can also share and remove their own copies. The higher role applies when a member has more than one grant.</p>
    <p className="dim">Workspace admins can remove anyone’s copies here and give individual members viewer or editor access.</p>
    {!members.length && <p>Add members below or sync your company directory to give someone access.</p>}
    {members.map(member=>{
      const role = space.grants?.find(g=>g.target===member.id)?.role || 'remove';
      const inherited = team.membership?.filter(row=>row.member===member.id).flatMap(row=>{
        const group = members.find(person=>person.id===row.team);
        const access = space.grants?.find(g=>g.target===row.team);
        return group && access ? [access.role+' via '+group.name] : [];
      });
      return <div key={member.id} className="team-line">
        <div><strong>{member.name}</strong><p className="dim small">
          {member.kind === 'Group' ? 'Group':'Member'}{!member.active ? ' · Suspended' : inherited?.length ? ' · '+inherited.join(' · ') : ''}
        </p></div>
        <select className="input" aria-label={'Role for '+member.name} disabled={busy} value={role}
          onChange={event=>void grant(member.id,event.target.value)}>
          <option value="remove">No direct access</option><option value="viewer">Viewer</option><option value="editor">Editor</option>
          {member.kind==='User' && <option value="admin">Workspace admin</option>}
        </select>
      </div>;
    })}
    <Limits team={team} space={space} run={run} busy={busy}/>
  </section>;
}

function Directory({team,run,busy}:Props) {
  return <section className="panel stack">
    <h2>Organization members</h2>
    {team.directorySync ? <>
      <p>Manage membership and groups in your company directory. Changes take effect when your directory sends an update.</p>
      <details><summary>Advanced</summary><p>SCIM base URL</p><code>{location.origin}/team-api/scim/v2</code></details>
      {team.directory?.map(person=><div className="team-line" key={person.id}>
        <span>{person.name}</span><span className="small dim">{person.kind==='Group'?'Group':person.active?'Active':'Suspended'}</span>
      </div>)}
    </> : <>
      <p className="dim">Add a verified work email, then assign a workspace role. Send the studio address yourself.</p>
      <form className="team-line" onSubmit={event=>{
        event.preventDefault();
        const form = event.currentTarget;
        const email = new FormData(form).get('email');
        void run(async()=>{await request(team,'member',{email}); form.reset();},'Member added. Assign a workspace role to grant access.');
      }}>
        <Field label="Work email"><input name="email" type="email" required maxLength={254} className="input"/></Field>
        <Button disabled={busy} type="submit">Add member</Button>
      </form>
      {team.directory?.filter(user=>user.kind==='User' && user.id!==team.who.id).map(user=>
        <div className="team-line" key={user.id}><span>{user.name}{!user.active && ' · Suspended'}</span>
          <div className="row wrap">
          <Button size="small" disabled={busy} onClick={()=>{
            if (confirm(user.active?'Suspend '+user.name+' in all workspaces and keep their roles?':'Restore '+user.name+' with their existing roles?')) {
              void run(async()=>{await request(team,'member',{id:user.id,version:user.version,active:!user.active});},
                user.active?'Member suspended.':'Member restored.');
            }
          }}>{user.active?'Suspend':'Restore'}</Button>
          <Button size="small" disabled={busy} onClick={()=>{
            if (confirm('Remove ' + user.name + ' from all workspaces and end their access?')) {
              void run(async()=>{await request(team,'member',{id:user.id,remove:true});}, 'Access removed.');
            }
          }}>Remove member</Button>
          </div>
        </div>)}
      <h2>Groups</h2>
      <p className="dim">A group can give its members a role in several workspaces. Add people here, then choose access and storage limits in each workspace.</p>
      {team.directory?.filter(person=>person.kind==='Group').map(group=>
        <GroupForm key={group.id+'-'+group.version} team={team} group={group} busy={busy} run={run}/>)}
      <GroupForm team={team} busy={busy} run={run}/>
      <details className="team-border">
        <summary>Advanced · Sync a company directory</summary>
        <p>Set <code>TEAM_SCIM_TOKEN</code> on the private team server to a random token of at least 32 characters. Restart the service and configure your directory to use that bearer token at <code>{location.origin}/team-api/scim/v2</code>.</p>
        <p>Map each verified email to <code>userName</code>. Your directory will manage members and groups. The owner still assigns workspace access and limits here.</p>
      </details>
    </>}
  </section>;
}

function SharedFiles({team,space,busy,run}:SpaceProps) {
  const films = useLive(projects.items);
  const allEdits = useLive(edits.items);
  const timelines = allEdits.filter(edit=>!edit.room);
  const pending = useRef<AbortController | null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const [transferring,setTransferring] = useState(false);
  const [selection,select] = useState('');
  const options = [...films.map(film=>({kind:'film' as const, key:'film'+film.id, name:film.title||'Untitled film', async build(){
    const {file,missing} = await exportBundle(film);
    if (missing) throw Error('This film is missing media. Restore the missing files before sharing.');
    return file;
  }})),...timelines.map(edit=>({kind:'edit' as const,key:'edit'+edit.id,name:edit.name||'Untitled edit',build:()=>exportEditBundle(edit)}))];
  const project = options.find(p=>p.key===selection) || options[0];
  const available = space.maxUpload ?? Math.max(0,Math.min(team.maxFileSize,space.available ?? space.bytes-space.used,
    team.limit !== undefined && team.used !== undefined ? team.limit-team.used : Infinity));
  function transfer(fn:(signal:AbortSignal)=>Promise<void>,success?:string) {
    void run(async()=>{
      const control = new AbortController();
      pending.current = control;
      setTransferring(true);
      try {await fn(control.signal);}
      finally {pending.current = null; setTransferring(false);}
    },success);
  }
  function get(item:SharedProject,open:boolean) {
    if (open && !confirm('Save a new local copy of “'+item.name+'” with its media? It stays in this browser after you sign out.')) return;
    transfer(async signal=>{
      const blob = await request<Blob>(team,'file?'+new URLSearchParams({space:space.id,id:item.id}),undefined,signal);
      if (!open) {
        const title = item.name.replace(/[^\p{L}\p{N} -]/gu,'').slice(0,64)||'project';
        return save(blob,title+(item.kind==='edit'?'.ohfedit':'.openhiggsfield.json'));
      }
      if (item.kind==='edit') {
        const edit = await readEditBundle(blob,inspectSharedMedia);
        signal.throwIfAborted();
        const copy = await edit.importCopy();
        go('editor/'+copy.id);
      } else {
        const film = await readBundle(await blob.text(),inspectSharedMedia);
        signal.throwIfAborted();
        const copy = await film.importCopy(true);
        go('cinema/'+copy.id);
      }
    });
  }
  return <section className="panel stack">
    <div className="team-line"><h2><FolderClosed size={21}/>{space.name}</h2><span>{space.role}</span></div>
    <meter aria-label="Workspace storage" min={0} max={space.bytes} value={Math.min(space.used,space.bytes)}/>
    <p className="small dim">{bytes(space.used)} of {bytes(space.bytes)} used · Up to {bytes(team.maxFileSize)} per project</p>
    {space.archived ? <p>This workspace is archived. Only you can access its copies. Review roles before restoring access.</p> :
      space.role !== 'viewer' && (!available ? <p>Your upload limit has been reached. Remove an old copy or ask the owner to review storage limits.</p> : project ? <>
      <p>Your next copy can be up to {bytes(available)}.{team.billingConfigured && ' The service also checks the current subscription when you upload.'}</p>
      <Field label="Local project">
        <select className="input" value={project.key} disabled={busy} onChange={event=>select(event.target.value)}>
          {options.map(p=><option key={p.key} value={p.key}>{p.kind==='edit'?'Editing Room':'Cinema'} · {p.name}</option>)}
        </select>
      </Field>
      <p className="dim">Members can save this entire copy, including trimmed footage and muted audio. Your original stays here.</p>
      <div><Button tone="lime" disabled={busy} onClick={()=>transfer(async signal=>{
        const file = await project.build();
        signal.throwIfAborted();
        if (file.size>available) throw Error('This copy needs '+bytes(file.size)+'. Choose a smaller project or ask for more space.');
        const data = new URLSearchParams({space:space.id,name:project.name.slice(0,120),kind:project.kind});
        await request(team,'upload?'+data,file,signal);
      },'Project shared with this workspace.')}><FilePlus2 size={16}/> Share a copy</Button></div>
    </> : <div className="row wrap"><p>Make a project in Cinema or Editing Room to share a copy.</p>
      <LinkButton href="#/cinema" tone="lime">Start a film</LinkButton><LinkButton href="#/editor?tool=moments">Edit video</LinkButton></div>)}
    {space.role !== 'viewer' && allEdits.length > timelines.length && <details>
      <summary>Share multitrack edits</summary>
      <p className="dim">These edits stay in this browser. Open one in Editing Room and export its project archive to share every track and source file.</p>
      <div className="row wrap">{allEdits.map(edit=>edit.room &&
        <LinkButton key={edit.id} href={'#/editor/'+encodeURIComponent(edit.id)} size="small">
          {edit.name || 'Untitled edit'} · {edit.room.clips} {edit.room.clips === 1 ? 'clip' : 'clips'} · {clock(edit.room.duration)}
        </LinkButton>)}</div>
    </details>}
    {transferring && <div className="team-line"><p role="status">Transferring project…</p>
      <Button onClick={()=>pending.current?.abort()}>Cancel transfer</Button></div>}
    {!space.items.length && <p className="dim">No shared projects yet.</p>}
    {space.items.map(item=><div className="team-line team-border" key={item.id}>
      <div><strong>{item.name}</strong><p className="small dim">{item.kind==='edit'?'Editing Room':'Cinema'} · {bytes(item.size)} · {new Date(item.created).toLocaleString()}</p>
        <p className="small dim">{item.creator}</p></div>
      <div className="row wrap">
        <Button size="small" disabled={busy} onClick={()=>get(item,true)}>Open a copy</Button>
        <Button size="small" disabled={busy} onClick={()=>get(item,false)}><Download size={14}/>Download</Button>
        {(team.who.owner || space.role==='admin' || (space.role==='editor' && item.authorId===team.who.id)) &&
          <Button size="small" disabled={busy} onClick={()=>{
            if (confirm('Permanently remove this shared copy of “'+item.name+'”?')) void run(async()=>{
              await request(team,'remove',{space:space.id,id:item.id});
            },'Shared copy removed.');
          }}>Remove</Button>}
      </div>
    </div>)}
  </section>;
}

export function WorkspaceView(props:Props) {
  const {team,run,busy} = props;
  const [selected,setSelected] = useState('');
  const space = team.spaces.find(s=>s.id===selected) || team.spaces[0];
  return <>
    {space && <Field label="Current workspace"><select className="input" value={space.id} disabled={busy} onChange={event=>setSelected(event.target.value)}>
      {team.spaces.map(s=><option value={s.id} key={s.id}>{s.name}{!!s.archived && ' · Archived'}</option>)}</select></Field>}
    {space ? <SharedFiles {...props} key={space.id} space={space}/> :
      <p className="dim">{team.who.owner?'Start with a workspace for one production.':'Ask your team owner to grant access to a workspace.'}</p>}
    {space && (team.who.owner || space.role==='admin') && <Access {...props} key={'access-'+space.id} space={space}/>}
    {team.who.owner && <>
      <section className="panel stack">
        {space && <details><summary>Edit workspace settings</summary>
          <SpaceForm key={space.id + space.name + space.bytes} team={team} run={run} busy={busy} space={space} onSave={setSelected}/>
          <div className="team-line team-border">
            <p className="dim">{space.archived?'Restoring reopens access under the listed roles.':'Archiving ends member access and keeps all copies, roles and limits. Copies still count toward storage.'}</p>
            <Button disabled={busy} onClick={()=>{
              if (confirm(space.archived?'Restore team access to “'+space.name+'”?':'Archive “'+space.name+'” and end member access?')) {
                void run(async()=>{await request(team,'archive',{space:space.id,archived:!space.archived});},
                  space.archived?'Workspace restored.':'Workspace archived.');
              }
            }}>{space.archived?'Restore workspace':'Archive workspace'}</Button>
          </div>
        </details>}
        <h2>New workspace</h2><SpaceForm team={team} run={run} busy={busy} onSave={setSelected}/>
      </section>
      <Directory {...props}/>
      <UsageReport team={team}/>
      <ActivityLog {...props}/>
    </>}
  </>;
}
