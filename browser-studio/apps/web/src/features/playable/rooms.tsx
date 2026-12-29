import { Button, Dialog, Field } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { privateCode } from '../../kit/room-access.ts';
import { RoomMembers, useHostedRoom, Waiting } from '../../kit/room-host.tsx';
import { Preview } from './preview.tsx';
import { problem, readProject, type Project } from './project.ts';

interface Session { name:string; code:string; host?:Project }
interface Result { name:string; score:number; won:boolean }

function GameRoom({session,close}:{session:Session;close:()=>void}) {
  const [doc] = useState(()=>{
    const d = new Y.Doc();
    if (session.host) d.getMap('game').set('design',{...session.host,players:1,brief:'',destination:''});
    return d;
  });
  const room = useHostedRoom('playable',session.code,doc,session.name,!!session.host);
  const [project,game] = useState<Project>();
  const [rows,scores] = useState<Result[]>([]);
  useEffect(()=>{
    const design = doc.getMap('game'), results = doc.getMap<Result>('results');
    const readDesign = () => {
      try {
        const value = readProject(design.get('design'));
        if (value.mode==='games' && !problem(value)) game(value);
      } catch { game(undefined); }
    };
    const readResults = () => scores([...results.values()].filter(r=>r && typeof r.name==='string' &&
      Number.isSafeInteger(r.score) && typeof r.won==='boolean').slice(-24));
    readDesign();
    readResults();
    design.observe(readDesign);
    results.observe(readResults);
    return ()=>{ design.unobserve(readDesign); results.unobserve(readResults); };
  },[doc]);
  if (room.error || !room.role || room.role==='waiting') return <Waiting session={room} close={close}/>;
  return <div className="stack">
    <div className="row wrap between">
      <RoomMembers session={room} close={close}/>
      <strong>{room.others.filter(p=>p.role!=='waiting').length+1} in the room</strong>
    </div>
    {room.role==='host' && <p>Open Access to get your code. Allow editing to let a player post scores, or viewing to follow along.</p>}
    {room.role==='viewer' ? <p>Watching scores · {project?.title}</p> : project && <Preview project={project} result={(score,won)=>{
      doc.getMap<Result>('results').set(String(doc.clientID),{name:session.name,score,won});
    }}/>}
    <h2>Latest rounds</h2>
    {!rows.length && <p className="dim">Scores appear as each player finishes.</p>}
    <ul aria-live="polite">{rows.map((r,i)=><li className="row between" key={i}>
      <span>{r.name.slice(0,28)}</span><strong>{r.won?'Won':'Round over'} · {r.score}</strong>
    </li>)}</ul>
  </div>;
}

export function Rooms({project,disabled}:{project:Project;disabled:boolean}) {
  const [visible,show] = useState(false);
  const [name,rename] = useState('');
  const [code,enter] = useState('');
  const [session,start] = useState<Session>();
  const close = () => { show(false); start(undefined); };
  return <>
    <Button disabled={disabled} onClick={()=>show(true)}>Game room</Button>
    <Dialog open={visible} title="Game room" onClose={close}>
      {session ? <GameRoom session={session} close={close}/> : <div className="stack">
        <p>Play the same game in separate tabs of this browser profile. Approved players share the design, pictures, names and scores. Closing the host ends the room.</p>
        <Field label="Player name"><input className="input" value={name} onChange={e=>rename(e.target.value)} maxLength={28}/></Field>
        <Button tone="lime" disabled={!name.trim()||!!problem(project)} onClick={()=>start({code:'host-'+crypto.randomUUID(),name:name.trim(),host:project})}>Host this game</Button>
        <Field label="Or join with a room code"><input className="input" value={code} onChange={e=>enter(e.target.value.trim())}/></Field>
        <Button disabled={!name.trim()||!privateCode(code)} onClick={()=>start({code,name:name.trim()})}>Ask to join</Button>
      </div>}
    </Dialog>
  </>;
}
