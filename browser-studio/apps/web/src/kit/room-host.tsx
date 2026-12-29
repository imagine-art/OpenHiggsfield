import {useEffect,useRef,useState} from 'react';
import * as Y from 'yjs';
import {Button,Dialog} from '@openhiggsfield/ui';
import type {Grant,Participant,Position,RoomKind,RoomReply,RoomRequest} from './room-access.ts';

export function useHostedRoom(kind:RoomKind,code:string,doc:Y.Doc,name:string,hosting:boolean) {
  const [state,update]=useState<{self:number;members:Participant[]}>({self:0,members:[]});
  const [error,warn]=useState('');
  const [points,setPoints]=useState<Record<number,Position|undefined>>({});
  const port=useRef<MessagePort|null>(null);
  const last=useRef(0);
  useEffect(()=>{
    let active=true;
    let worker:SharedWorker;
    let editable=false;
    let beat:number|undefined;
    const send=(message:RoomRequest)=>port.current?.postMessage(message);
    const sendPatch=(data:Uint8Array,origin:unknown)=>{
      if(origin!==worker && editable)send({event:'patch',data});
    };
    function leave(){
      if(!active)return;
      active=false;
      clearInterval(beat);
      doc.off('update',sendPatch);
      send({event:'leave'});
      port.current?.close();
      port.current=null;
      window.removeEventListener('pagehide',leave);
    }
    function fail(reason:string){ if(active){warn(reason);leave();} }
    queueMicrotask(()=>{
      if(!active)return;
      try {
        worker=new SharedWorker(new URL('./room-hub.worker.ts',import.meta.url),{type:'module',name:'studio-owned-rooms'});
        port.current=worker.port;
        worker.onerror=()=>fail('This browser could not open a private room. Try a supported browser on localhost.');
        worker.port.onmessage=(event:MessageEvent<RoomReply>)=>{
          if(!active)return;
          const msg=event.data;
          if(msg.event==='closed')fail(msg.reason);
          else if(msg.event==='patch')Y.applyUpdate(doc,msg.data,worker);
          else if(msg.event==='point')setPoints(now=>({...now,[msg.id]:msg.point??undefined}));
          else {
            const role=msg.members.find(member=>member.id===msg.self)?.role;
            editable=role==='editor'||role==='host';
            update({self:msg.self,members:msg.members});
          }
        };
        doc.on('update',sendPatch);
        send({event:'open',kind,code,name,...(hosting?{initial:Y.encodeStateAsUpdate(doc)}:{})});
        beat=window.setInterval(()=>send({event:'heartbeat'}),20000);
        window.addEventListener('pagehide',leave);
      } catch { fail('Private rooms require a browser with SharedWorker support.'); }
    });
    return leave;
  },[code,doc,hosting,kind,name]);
  const role=state.members.find(p=>p.id===state.self)?.role;
  const others=state.members.filter(p=>p.id!==state.self);
  const point=(point:Position|null)=>{
    if(point && performance.now()-last.current<55)return;
    last.current=performance.now();
    port.current?.postMessage({event:'point',point} satisfies RoomRequest);
  };
  const grant=(id:number,grant:Grant)=>port.current?.postMessage({event:'access',id,grant} satisfies RoomRequest);
  return {code,error,role,others,points,point,grant};
}
type Session=ReturnType<typeof useHostedRoom>;
export function Waiting({session,close}:{session:Session; close:()=>void}) {
  return <div className="panel stack">
    <h2>Private room</h2>
    <p role="status">{session.error||'Waiting for the host to approve access. Keep the host tab open.'}</p>
    <Button onClick={close}>Return to lobby</Button>
  </div>;
}
export function RoomMembers({session,close}:{session:Session;close:()=>void}) {
  const [open,setOpen]=useState(false);
  const {role,others,grant,code}=session;
  const count=others.filter(p=>p.role==='waiting').length;
  const host=role==='host';
  return <>
    <Button tone={count?'lime':'soft'} size="small" onClick={()=>setOpen(true)}>
      {host?'Access':role==='viewer'?'Viewing':'Editing'}{count?' ('+count+')':''}
    </Button>
    <Dialog open={open} title={host?'Room access':'Private room'} onClose={()=>setOpen(false)}>
      <div className="stack">
        {host&&<>
          <label className="stack small">Private room code
            <input readOnly className="input" value={code} onFocus={e=>e.target.select()}/>
          </label>
          <p className="dim small">Paste this code in another tab of this browser profile. Verify the name with your collaborator before granting access. Removing access stops future updates. Saved copies stay on this device.</p>
        </>}
        <p role="status">{others.length?'People in this room':'No other tabs have joined.'}</p>
        {others.map(member=><div key={member.id} className="panel stack">
          <strong style={{overflowWrap:'anywhere'}}>{member.name} · {member.role}</strong>
          {host&&<div className="row wrap">
            {member.role!=='viewer'&&<Button size="small" onClick={()=>grant(member.id,'viewer')}>Allow viewing</Button>}
            {member.role!=='editor'&&<Button size="small" onClick={()=>grant(member.id,'editor')}>Allow editing</Button>}
            <Button size="small" onClick={()=>grant(member.id,'remove')}>{member.role==='waiting'?'Decline':'Revoke access'}</Button>
          </div>}
        </div>)}
        <Button onClick={close}>{host?'End room for everyone':'Leave room'}</Button>
      </div>
    </Dialog>
  </>;
}

/** The host can roll the live document back to any checkpoint saved this session. */
export function RoomHistory<T>({versions,restore}:{versions:{value:T;name:string;time:number}[];restore:(value:T)=>void}) {
  const [open,setOpen]=useState(false);
  if(!versions.length)return null;
  return <>
    <Button size="small" onClick={()=>setOpen(true)}>History ({versions.length})</Button>
    <Dialog open={open} title="Room versions" onClose={()=>setOpen(false)}>
      <div className="stack">
        <p className="dim small">Restoring changes the live room for everyone. Save a version before restoring if you want to keep unsaved changes. Saved copies stay in Projects after this session ends.</p>
        {versions.map(({value,name,time},i)=><div key={i} className="row wrap panel">
          <strong className="grow" style={{overflowWrap:'anywhere'}}>{name||'Untitled'}</strong>
          <span className="dim small">{new Date(time).toLocaleTimeString()}</span>
          <Button size="small" onClick={()=>{
            if(!confirm('Replace the live project with version '+(i+1)+'? Unsaved edits will be lost.'))return;
            restore(value);
            setOpen(false);
          }}>Restore version {i+1}</Button>
        </div>)}
      </div>
    </Dialog>
  </>;
}
