import * as Y from 'yjs';

export type RoomRole = 'host' | 'waiting' | 'viewer' | 'editor';
export type RoomKind = 'canvas' | 'cinema' | 'playable';
export type Grant = 'viewer' | 'editor' | 'remove';
export interface Participant {id:number; name:string; role:RoomRole}
export interface Position {x:number; y:number}
export type RoomRequest =
  | {event:'open'; kind:RoomKind; code:string; name:string; initial?:Uint8Array}
  | {event:'leave'|'heartbeat'}
  | {event:'access'; id:number; grant:Grant}
  | {event:'patch'; data:Uint8Array}
  | {event:'point'; point:Position|null};
export type RoomReply =
  | {event:'roster'; self:number; members:Participant[]}
  | {event:'patch'; data:Uint8Array}
  | {event:'point'; id:number; point:Position|null}
  | {event:'closed'; reason:string};

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function privateCode(code:string) {
  return code.startsWith('host-') && uuid.test(code.slice(5));
}
interface Room { doc:Y.Doc; owner:Peer; members:Set<Peer>; address:string }
interface Peer extends Participant { send:(data:RoomReply)=>void; seen:number; room?:Room; closed:boolean }
const valid = (data:unknown):data is Uint8Array => data instanceof Uint8Array && data.byteLength>0 && data.byteLength<=8*1024*1024;

/**
 * One dispatcher per worker, one identity per port. A room code permits asking
 * for access. Only the original host port can admit people or close the room.
 * Documents exist in RAM until the owner leaves or the heartbeat expires.
 */
export function createRoomHub(now=Date.now) {
  const rooms = new Map<string,Room>();
  let id=0;
  function announce(room:Room) {
    const members = Array.from(room.members,({id,name,role})=>({id,name,role}));
    for (const peer of room.members) {
      const visible = peer.role==='host' ? members :
        peer.role==='waiting' ? members.filter(m=>m.id===peer.id) : members.filter(m=>m.role!=='waiting');
      peer.send({event:'roster',self:peer.id,members:visible});
    }
  }
  function finish(peer:Peer,reason:string) {
    if(peer.closed)return;
    peer.closed=true;
    peer.send({event:'closed',reason});
    const room=peer.room;
    peer.room=undefined;
    if(!room)return;
    room.members.delete(peer);
    if(peer!==room.owner) { announce(room);return; }
    rooms.delete(room.address);
    room.doc.destroy();
    for(const member of room.members){
      member.room=undefined;
      finish(member,'The host ended this room. Ask for a new code to reconnect.');
    }
    room.members.clear();
  }
  function connect(send:Peer['send']) {
    const peer:Peer={id:++id,role:'waiting',name:'Guest',send,seen:now(),closed:false};
    return (msg:RoomRequest)=>{
      if(peer.closed || !msg || typeof msg!=='object')return;
      peer.seen=now();
      if(msg.event==='leave') return finish(peer,'You left this room.');
      if(msg.event==='heartbeat') return;
      if(msg.event==='open' && !peer.room) {
        if(typeof msg.code!=='string'||!privateCode(msg.code)||!['canvas','cinema','playable'].includes(msg.kind))return finish(peer,'Invalid invite.');
        peer.name=typeof msg.name==='string'?msg.name.trim().slice(0,28)||'Guest':'Guest';
        const address=msg.kind+'/'+msg.code;
        const existing=rooms.get(address);
        if(msg.initial!==undefined){
          if(existing || !valid(msg.initial))return finish(peer,'Could not start this room. Try a new code or a smaller project.');
          const doc=new Y.Doc();
          try {Y.applyUpdate(doc,msg.initial);} catch {doc.destroy();return finish(peer,'Invalid project data.');}
          peer.role='host';
          peer.room={doc,owner:peer,members:new Set([peer]),address};
          rooms.set(address,peer.room);
        } else {
          if(!existing)return finish(peer,'Room unavailable. Open the host tab first and check the code and browser profile.');
          if(existing.members.size>=24)return finish(peer,'This room is full.');
          peer.room=existing;
          existing.members.add(peer);
        }
        announce(peer.room);
        return;
      }
      const room=peer.room;
      if(!room)return;
      if(msg.event==='access' && peer===room.owner) {
        const target=Array.from(room.members).find(other=>other.id===msg.id);
        if(!target || target===peer)return;
        if(msg.grant==='remove')return finish(target, 'The host removed your access. You may request a new invite.');
        if(!['editor','viewer'].includes(msg.grant))return;
        target.role=msg.grant;
        target.send({event:'patch',data:Y.encodeStateAsUpdate(room.doc)});
        announce(room);
        return;
      }
      if(peer.role!=='editor' && peer.role!=='host')return;
      if(msg.event==='patch'){
        if(!valid(msg.data))return finish(peer,'Update too large. Save a smaller copy and try again.');
        try { Y.applyUpdate(room.doc,msg.data); } catch { return finish(peer,'Invalid project update.'); }
        for(const other of room.members) if(other!==peer && other.role!=='waiting')other.send({event:'patch',data:msg.data});
      }
      if(msg.event==='point' && (msg.point===null || (Number.isFinite(msg.point?.x)&&Number.isFinite(msg.point?.y)))) {
        const point=msg.point===null ? null : {x:msg.point.x,y:msg.point.y};
        for(const other of room.members)if(other!==peer && other.role!=='waiting')other.send({event:'point',id:peer.id,point});
      }
    };
  }
  function expire(){
    for(const room of rooms.values())for(const member of room.members) {
      if(now()-member.seen>150000)finish(member,'The room timed out. Reopen it from your latest saved version.');
    }
  }
  return {connect,expire};
}
