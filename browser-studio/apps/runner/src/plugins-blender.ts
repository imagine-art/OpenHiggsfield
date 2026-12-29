import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const maximum=16_000_000;
interface Session {
  ticket:string; code:string; expires:number; version?:string; anchor?:string; file?:Buffer;
  stage:'waiting'|'connected'|'approved'|'taken'|'imported'|'failed';
}
// Only self-contained, ordinary scene data. The add-on never opens browser-provided paths.
function isArtwork(data:Buffer) {
  if (data.length<28 || data.length>maximum || data.toString('ascii',0,4)!=='glTF' ||
    data.readUInt32LE(4)!==2 || data.readUInt32LE(8)!==data.length || data.toString('ascii',16,20)!=='JSON') return false;
  const end=20+data.readUInt32LE(12);
  if (end+8>=data.length || data.toString('ascii',end+4,end+8)!=='BIN\u0000' ||
    end+8+data.readUInt32LE(end)!==data.length) return false;
  try {
    const doc=JSON.parse(data.toString('utf8',20,end), (key,value)=>{
      if(key==='uri') throw Error('External resource');
      return value;
    });
    return doc?.asset?.version==='2.0' && doc.buffers?.length===1 && Array.isArray(doc.images)
      && doc.images.length>=1 && doc.images.length<=3 && doc.meshes?.length===doc.images.length
      && doc.images.every((image:{bufferView?:number})=>Number.isInteger(image.bufferView));
  } catch {return false;}
}

export function transfers(now=Date.now) {
  const active = new Map<string,Session>();
  function expire() {
    for(const [ticket,session] of active) if(session.expires<=now()) active.delete(ticket);
  }
  return (studio:boolean, ticket:string, action:string, data:Buffer) => {
    expire();
    if(studio && action==='open') {
      if(active.size>=6) throw Error('Close another connection or wait ten minutes.');
      const next:Session={ticket:randomBytes(24).toString('hex'),code:randomBytes(12).toString('hex'),expires:now()+600_000,stage:'waiting'};
      active.set(next.ticket,next);
      setTimeout(expire,600_010).unref();
      return {ticket:next.ticket,code:next.code,expires:next.expires};
    }
    const session = studio ? active.get(ticket) : Array.from(active.values()).find(s=>s.code===ticket);
    if (!session) throw Error('This connection has expired. Start a new one.');
    const {stage} = session;
    if (action==='close') {active.delete(session.ticket);return {stage:'closed'};}
    if(studio && action==='status') return {stage,version:session.version,anchor:session.anchor,expires:session.expires};
    if (studio && action==='approve' && stage==='connected') {
      if(!isArtwork(data)) throw Error('The artwork could not be prepared. Use the download instead.');
      session.file=data;session.stage='approved';
      return {stage:session.stage};
    }
    if(!studio && action==='connect' && stage==='waiting') {
      const input = JSON.parse(data.toString('utf8')) as {anchor?:unknown;version?:unknown};
      if(typeof input.version!=='string' || typeof input.anchor!=='string') throw Error('Check the Blender add-on.');
      session.version=input.version.slice(0,80);
      session.anchor=input.anchor.slice(0,100);
      session.code=randomBytes(24).toString('hex');
      session.stage='connected';
      return {stage:session.stage,receiver:session.code};
    }
    if(!studio && action==='take' && stage==='approved' && session.file) {
      session.stage='taken';
      const file=session.file; delete session.file;
      return file;
    }
    if(!studio && action==='finish' && stage==='taken') {
      session.stage=JSON.parse(data.toString('utf8'))?.imported===true ? 'imported':'failed';
      return {stage:session.stage};
    }
    throw Error('Check the connection and approve one import in the studio first.');
  };
}

const transfer=transfers();
export async function blenderRequest(req:IncomingMessage,res:ServerResponse,studio:boolean) {
  const answer=(code:number,result:object)=>{
    res.writeHead(code,{'cache-control':'no-store','content-type':Buffer.isBuffer(result)?'model/gltf-binary':'application/json'});
    res.end(Buffer.isBuffer(result)?result:JSON.stringify(result));
  };
  if(req.method!=='POST' || (!studio && (req.headers.origin!==undefined || req.headers['sec-fetch-site']!==undefined))) {
    return answer(403,{error:'Open the local studio or use its Blender add-on.'});
  }
  const action=new URL(req.url!,'http://localhost').searchParams.get('action') ?? '';
  const approve=studio && action==='approve';
  if (req.headers['content-type']!==(approve?'application/octet-stream':'application/json')) return answer(415,{error:'Check the Blender add-on.'});
  let length=0;
  const parts:Buffer[]=[];
  for await(const piece of req) {
    length+=piece.length;
    if(length>(approve?maximum:1024)) return answer(413,{error:'Use the download for larger transfers.'});
    parts.push(piece);
  }
  try {
    const key=req.headers.authorization?.match(/^Bearer ([a-f0-9]{24,48})$/)?.[1] ?? '';
    return answer(200,transfer(studio,key,action,Buffer.concat(parts)));
  } catch(e) {return answer(400,{error:e instanceof SyntaxError?'Check the Blender add-on.':(e as Error).message});}
}
