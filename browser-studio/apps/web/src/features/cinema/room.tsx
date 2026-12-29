import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { newProject, newShot, projects } from '@openhiggsfield/studio-core';
import type { Project } from '@openhiggsfield/contracts';
import { Button, Field } from '@openhiggsfield/ui';
import { useKept, useLive } from '../../kit/live.ts';
import {privateCode} from '../../kit/room-access.ts';
import {RoomHistory, RoomMembers, useHostedRoom, Waiting} from '../../kit/room-host.tsx';
import { go } from '../../kit/router.ts';

import { editText } from '../../kit/live-text.ts';
export { editText };
function field(text: Y.Text) {
  return { className: 'input', value: text.toString(), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => editText(text, e.target.value) };
}
export function roomProject(doc: Y.Doc) {
  return newProject({ title: doc.getText('title').toString(), shots: doc.getArray<string>('shots').toArray().map(id =>
    newShot({ title: doc.getText('title-' + id).toString(), action: doc.getText(id).toString() })) });
}
function projectDoc(source?:Project) {
    const d = new Y.Doc();
    if (source) {
      d.getText('title').insert(0, source.title);
      for (const shot of source.shots) {
        const id = crypto.randomUUID();
        d.getArray<string>('shots').push([id]);
        d.getText(id).insert(0, shot.action);
        d.getText('title-' + id).insert(0, shot.title);
      }
    }
    return d;
}
function Session({ room, source, relay, close }: { room: string; source?: Project; relay: boolean; close: () => void }) {
  const [doc] = useState(()=>projectDoc(source));
  const [, redraw] = useState(0);
  const [connection, report] = useState(relay ? 'Connecting to relay' : 'This browser only');
  const [peers, count] = useState(1);
  const [error, warn] = useState('');
  useEffect(() => {
    const provider = new WebsocketProvider('ws://127.0.0.1:1234', 'studio-' + room, doc, { connect: relay });
    if (!relay) provider.connectBc();
    const update = () => redraw(i => i + 1);
    doc.on('update', update);
    provider.on('status', ({ status }: { status: string }) => report('Relay · ' + status));
    provider.awareness.on('change', () => count(provider.awareness.getStates().size));
    return () => { doc.off('update', update); provider.destroy(); provider.awareness.destroy(); };
  }, [doc, room, relay]);
  const shots = doc.getArray<string>('shots');
  return <div className="panel stack">
    <div className="row between wrap"><h2>Live script</h2><small role="status">{connection} · {peers} present</small></div>
    <Field label="Send this room code to your collaborator"><input className="input" readOnly value={room} onFocus={e => e.target.select()} /></Field>
    <p className="dim">Everyone in this room can edit the film title and shot text. Save a copy before leaving. Media and camera settings stay with the original.</p>
    <input aria-label="Shared film title" placeholder="Film title" {...field(doc.getText('title'))} />
    {shots.toArray().map((id, i) => <div className="stack" key={id}>
      <div className="row"><b>{i+1}</b><input aria-label={'Shot title ' + (i+1)} {...field(doc.getText('title-' + id))} />
        <Button size="small" onClick={() => shots.delete(i, 1)}>Remove</Button></div>
      <textarea aria-label={'Shot action ' + (i+1)} {...field(doc.getText(id))} />
    </div>)}
    <div className="row wrap"><Button onClick={() => shots.push([crypto.randomUUID()])}>Add shot</Button>
      <Button tone="lime" disabled={!shots.length} onClick={() => {
        const copy = roomProject(doc);
        void projects.save(copy).then(() => go('cinema/' + copy.id)).catch(e => warn(e.message));
      }}>Save a copy and open</Button><Button onClick={close}>Leave room</Button></div>
    {error && <p role="alert">{error}</p>}
  </div>;
}
function HostedScript({room,source,close,name}:{room:string;source?:Project;close:()=>void;name:string}) {
  const [doc]=useState(()=>projectDoc(source));
  const session=useHostedRoom('cinema',room,doc,name,!!source);
  const [,redraw]=useState(0);
  const [saved,tell]=useState('');
  const [versions,record]=useState<{value:Project;name:string;time:number}[]>([]);
  const [error,warn]=useState('');
  const [saving,wait]=useState(false);
  useEffect(()=>{
    const update=()=>redraw(version=>version+1);
    doc.on('update',update);
    return ()=>{doc.off('update',update)};
  },[doc]);
  if(session.error||!session.role||session.role==='waiting') return <Waiting session={session} close={close}/>;
  const shots=doc.getArray<string>('shots');
  const editable=session.role!=='viewer';
  const leave=()=>{
    if(session.role!=='host'||confirm('End the room for everyone? Save a version first to keep your changes.'))close();
  };
  async function save() {
    const version=roomProject(doc);
    wait(true);
    warn('');
    try {
      await projects.save(version);
      tell(version.id);
      record(all=>[...all,{value:version,name:version.title,time:Date.now()}]);
    } catch(e){warn((e as Error).message)}
    finally{wait(false)}
  }
  return <section className="panel stack">
    <div className="row wrap">
      <h2>Private script</h2><RoomMembers session={session} close={leave}/>
      <Button size="small" onClick={leave}>{session.role==='host'?'End room':'Leave room'}</Button>
    </div>
    <p className="small dim">Only the title and shot text are shared. Each saved version is a separate local project.</p>
    <input aria-label="Private film title" readOnly={!editable} {...field(doc.getText('title'))}/>
    {shots.toArray().map((id,i)=><div key={id} className="panel stack">
      <label className="stack small">Shot title {i+1}<input readOnly={!editable} {...field(doc.getText('title-'+id))}/></label>
      <label className="stack small">Shot action {i+1}<textarea rows={3} readOnly={!editable} {...field(doc.getText(id))}/></label>
      {editable&&<Button size="small" onClick={()=>shots.delete(i,1)}>Remove shot {i+1}</Button>}
    </div>)}
    {editable&&<div className="row wrap">
      <Button onClick={()=>shots.push([crypto.randomUUID()])}>Add shot</Button>
      <Button tone="lime" busy={saving} disabled={!shots.length} onClick={()=>void save()}>Save version</Button>
      {session.role==='host'&&<RoomHistory versions={versions} restore={version=>doc.transact(()=>{
        editText(doc.getText('title'),version.title);
        shots.delete(0,shots.length);
        for(const shot of version.shots){
          const id=crypto.randomUUID();
          shots.push([id]);
          doc.getText(id).insert(0,shot.action);
          doc.getText('title-'+id).insert(0,shot.title);
        }
      })}/>}
      {saved&&<a target="_blank" rel="noreferrer" href={'#/cinema/'+saved}><u>Open version</u></a>}
    </div>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
export function Collaboration() {
  const items = useLive(projects.items);
  const [selected, choose] = useState('');
  const [code, type] = useState('');
  const [relay, toggle] = useState(false);
  const [room, join] = useState<{ room: string; source?: Project }>();
  const [profile]=useKept('profile.name','');
  const [name,rename]=useState(profile);
  if(room&&privateCode(room.room))return <HostedScript {...room} name={name.trim()||'Guest'} close={()=>join(undefined)}/>;
  return room ? <Session {...room} relay={relay} close={() => join(undefined)} /> :
    <div className="panel stack"><h2>Write together</h2>
      <p className="dim">Share a live script across tabs. For other devices use a trusted local Yjs relay on port 1234 through an SSH tunnel. Anyone with an ordinary code and relay access can edit.</p>
      {!relay&&typeof SharedWorker!=='undefined'&&<div className="stack">
        <p className="dim small">Private rooms work in tabs of this browser profile. The host can admit viewers or editors and revoke access. Keep the host tab open while collaborating.</p>
        <Field label="Room display name"><input className="input" maxLength={28} placeholder="Guest" value={name} onChange={e=>rename(e.target.value)}/></Field>
      </div>}
      <label><input type="checkbox" checked={relay} onChange={e => toggle(e.target.checked)} /> Use local relay</label>
      <div className="row wrap"><select className="input grow" aria-label="Starting script" value={selected} onChange={e => choose(e.target.value)}>
        <option value="">Blank script</option>{items.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select><Button onClick={() => join({ room: crypto.randomUUID(), source: projects.find(selected) ?? newProject({ shots: [newShot()] }) })}>Start room</Button>
        {!relay&&typeof SharedWorker!=='undefined'&&<Button tone="lime" onClick={()=>join({room:'host-'+crypto.randomUUID(),source:projects.find(selected)??newProject({shots:[newShot()]})})}>Host private room</Button>}</div>
      <div className="row wrap"><input className="input grow" aria-label="Room code" placeholder="Room code" value={code} onChange={e => type(e.target.value.trim())} />
        <Button disabled={privateCode(code)?relay||typeof SharedWorker==='undefined':!/^[0-9a-f-]{36}$/.test(code)} onClick={() => join({ room: code })}>Join room</Button></div>
    </div>;
}
