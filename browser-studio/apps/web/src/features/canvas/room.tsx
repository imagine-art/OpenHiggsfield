import { useEffect, useRef, useState } from 'react';
import { WebsocketProvider } from 'y-websocket';
import { ArrowLeft, Copy, Link2, LockKeyhole, Network, Plus, Save, Users } from 'lucide-react';
import { flows } from '@openhiggsfield/studio-core';
import type { Flow } from '@openhiggsfield/contracts';
import { Button, Dialog, Field, LinkButton, toast } from '@openhiggsfield/ui';
import { useKept, useLive } from '../../kit/live.ts';
import { go, to } from '../../kit/router.ts';
import { Desk, type Collaborator, type Point } from './desk.tsx';
import { CanvasGraph } from './graph.ts';
import {privateCode} from '../../kit/room-access.ts';
import {RoomHistory, RoomMembers, useHostedRoom, Waiting} from '../../kit/room-host.tsx';

const palette = ['#9bc4ff', '#ffc58d', '#d7aeff', '#f2a7c3', '#89e0c4', '#ffd96a'];
const relayAllowed = location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname);
type Session = { code: string; source?: Flow; name: string; relay: boolean };
function Room({ session, close }: { session: Session; close: () => void }) {
  const { code, source, name, relay } = session;
  const [graph] = useState(() => {
    const model = new CanvasGraph(source);
    if (source) model.doc.getMap('meta').set('started', true);
    return model;
  });
  const [ready, setReady] = useState(!!source);
  const [status, report] = useState(relay ? 'Connecting' : 'Local tabs');
  const [peers, update] = useState<Collaborator[]>([]);
  const [invite, open] = useState(false);
  const [saving, save] = useState(false);
  const provider = useRef<WebsocketProvider | null>(null);
  const last = useRef(0);
  const inviteURL = new URL(to('canvas/room', { code, via: relay ? 'relay' : undefined }), location.href).href;
  useEffect(() => {
    const { doc } = graph;
    const connection = new WebsocketProvider('ws://127.0.0.1:1234', 'canvas-' + code, doc,
      { connect: relay, disableBc: relay });
    provider.current = connection;
    const awareness = connection.awareness;
    const refresh = ({ added }: { added: number[] }) => {
      // The loopback relay keeps no history. Greet new peers immediately.
      if (relay && added.some(id => id !== doc.clientID)) awareness.setLocalStateField('name', name);
      const others: Collaborator[] = [];
      for (const [id, user] of awareness.getStates()) {
        if (id === doc.clientID || typeof user?.name !== 'string') continue;
        const point = user.point;
        const p = Number.isFinite(point?.x) && Number.isFinite(point?.y) ? { x: point.x, y: point.y } : undefined;
        others.push({ id, name: user.name.slice(0, 28), color: palette[id % palette.length]!, point: p });
      }
      update(others);
    };
    const started = () => setReady(doc.getMap('meta').get('started') === true);
    doc.on('update', started);
    awareness.on('change', refresh);
    awareness.setLocalState({ name });
    connection.on('status', ({ status }: { status: string }) => report('Relay · ' + status));
    if (!relay) connection.connectBc();
    return () => {
      doc.off('update', started);
      awareness.off('change', refresh);
      awareness.setLocalState(null);
      connection.destroy();
      awareness.destroy();
      provider.current = null;
    };
  }, [graph, code, name, relay]);
  const point = (p: Point | null) => {
    if (p && performance.now() - last.current < 45) return;
    last.current = performance.now();
    provider.current?.awareness.setLocalStateField('point', p);
  };
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); toast('Copied'); }
    catch { toast('Select the text and copy it manually.', { bad: true }); }
  };
  const snapshot = async () => {
    const flow = graph.copy();
    save(true);
    try { await flows.save(flow); go('canvas/' + flow.id); }
    catch (e) { toast((e as Error).message, { bad: true }); save(false); }
  };
  const leave = () => {
    if (!ready || confirm('Leave without saving a local copy? The room disappears when everyone leaves.')) close();
  };
  if (!ready) return <div className="canvas-lobby"><div className="canvas-wait stack">
    <Users size={28} /><h1>Waiting for the canvas</h1><p role="status">{status}</p>
    <p className="dim">Keep the original room open. Check your code and make sure both editors selected the same connection.</p>
    <Button onClick={close}>Leave room</Button>
  </div></div>;
  return <div className="shared-desk">
    <div className="canvas-presence">
      <div className="canvas-count"><Users size={16} /><b role="status">{peers.length + 1} present</b><small>{status}</small></div>
      <div className="canvas-names">{peers.map(peer => <span key={peer.id} style={{ color: peer.color }}>{peer.name}</span>)}</div>
      <Button size="small" onClick={() => open(true)}><Link2 size={15} />Invite</Button>
      <Button size="small" busy={saving} onClick={() => void snapshot()} title="Save a local copy and leave"><Save size={14} />Save &amp; exit</Button>
    </div>
    <Desk first={graph.current.get()} sharing={{ graph, peers, point, leave }} />
    <Dialog open={invite} onClose={() => open(false)} title="Invite an editor">
      <div className="stack">
        <p className="dim">{relay ? 'Share with someone on the same trusted relay.' : 'Open the link in a second tab in this browser profile.'} Keep one editor connected until everyone has saved a copy.</p>
        {([['Invite link', inviteURL], ['Room code', code]] as const).map(([label, value]) =>
          <div className="row" key={label}>
            <input className="input" aria-label={label} readOnly value={value} onFocus={e => e.target.select()} />
            <Button aria-label={'Copy ' + label.toLowerCase()} onClick={() => void copy(value)}><Copy size={14} />{label}</Button>
          </div>)}
        <p className="small dim">Everyone with the code and connection can edit. Each editor attaches their own files and decides what to run.</p>
      </div>
    </Dialog>
  </div>;
}

function HostedCanvas({session,close}:{session:Session;close:()=>void}) {
  const [graph]=useState(()=>new CanvasGraph(session.source));
  const flow=useLive(graph.current);
  const room=useHostedRoom('canvas',session.code,graph.doc,session.name,!!session.source);
  const [saving,wait]=useState(false);
  const [saved,tell]=useState('');
  const [versions,record]=useState<{value:Flow;name:string;time:number}[]>([]);
  const leave=()=>{
    if(room.role!=='host'||confirm('End the room for everyone? Save a version first to keep your changes.'))close();
  };
  async function snapshot() {
    wait(true);
    const version=graph.copy();
    try {
      await flows.save({...version,name:(version.name||'Canvas')+' · '+new Date().toLocaleTimeString()});
      tell(version.id);
      record(all=>[...all,{value:version,name:version.name,time:Date.now()}]);
    } catch(e) { toast((e as Error).message,{bad:true}); }
    finally { wait(false); }
  }
  if(room.error||!room.role||room.role==='waiting')
    return <div className="canvas-lobby"><div className="canvas-wait"><Waiting session={room} close={close}/></div></div>;
  const peers=room.others.filter(p=>p.role!=='waiting').map(p=>({
    id:p.id,name:p.name,color:palette[p.id%palette.length]!,point:room.points[p.id],
  }));
  const access=<RoomMembers session={room} close={leave}/>;
  if(room.role==='viewer')return <div className="canvas-lobby"><div className="canvas-options stack">
    <div className="row wrap">{access}<Button onClick={leave}>Leave room</Button></div>
    <h1 style={{overflowWrap:'anywhere'}}>{flow.name||'Shared canvas'}</h1>
    <p>View only · {flow.nodes.length} boxes · {flow.edges.length} connections</p>
    {flow.nodes.map((node,i)=><section key={node.id} className="panel stack">
      <h2>{i+1}. {node.type}</h2>
      {Object.entries(node.data).map(([key,value])=><p key={key} style={{overflowWrap:'anywhere'}}>{key} · {value}</p>)}
      {flow.edges.filter(e=>e.to===node.id).map(e=><p key={e.id}>{e.input} from box {flow.nodes.findIndex(n=>n.id===e.from)+1}</p>)}
    </section>)}
  </div></div>;
  return <div className="shared-desk">
    <div className="canvas-presence" style={{flexWrap:'wrap'}}>
      <span className="small" role="status">{peers.length+1} present</span>{access}
      <Button size="small" busy={saving} onClick={()=>void snapshot()}>Save version</Button>
      {room.role==='host'&&<RoomHistory versions={versions} restore={value=>graph.change(current=>({...value,id:current.id}))}/>}
      {saved&&<a className="small" target="_blank" rel="noreferrer" href={to('canvas/'+saved)}><u>Open version</u></a>}
    </div>
    <Desk first={flow} sharing={{graph,peers,point:room.point,leave}}/>
  </div>;
}

export default function CanvasRoom({ query }: { query: URLSearchParams }) {
  const items = useLive(flows.items);
  const [source, select] = useState(query.get('source') ?? '');
  const [displayName] = useKept('profile.name', '');
  const [name, rename] = useState(displayName);
  const [code, input] = useState(query.get('code') ?? '');
  const [relay, toggle] = useState(false);
  const [session, enter] = useState<Session>();
  const selected = items.find(f => f.id === source);
  const useRelay = query.get('via') === 'relay';
  const join = (code: string, source?: Flow) => enter({ code, source, relay, name: name.trim() || 'Guest ' + codeName() });
  if (session && privateCode(session.code)) return <HostedCanvas session={session} close={()=>enter(undefined)}/>;
  if (session) return <Room session={session} close={() => enter(undefined)} />;
  return <div className="canvas-lobby"><div className="canvas-options">
    <LinkButton href="#/canvas" tone="plain" size="small"><ArrowLeft size={15} />All canvases</LinkButton>
    <h1>Live Canvas</h1>
    <p className="dim">Draw connections, refine prompts and move boxes together. Save your own copy before the last editor leaves.</p>
    <div className="canvas-settings">
      <Field label="Display name"><input className="input" maxLength={28} value={name} placeholder="Guest" onChange={e => rename(e.target.value)} /></Field>
      <Field label="Connection"><select aria-label="Connection" className="input" value={relay ? 'relay' : 'tabs'} onChange={e => toggle(e.target.value === 'relay')}>
        <option value="tabs">Local tabs</option>
        <option value="relay" disabled={!relayAllowed}>Local relay{!relayAllowed && ' · localhost only'}</option>
      </select></Field>
    </div>
    {(relay || useRelay) && <p className="small">{useRelay && !relay && 'This invite needs the local relay. '}Open the studio on localhost over HTTP. Run <code>npm run rooms</code> in browser-studio and use the same trusted relay on port 1234.</p>}
    <div className="canvas-choices">
      <article className="stack"><Network size={24} /><h2>Start a room</h2>
        <Field label="Start with a copy of"><select aria-label="Start with a copy of" className="input" value={source} onChange={e => select(e.target.value)}>
          <option value="">Blank canvas</option>{items.map(f => <option key={f.id} value={f.id}>{f.name || 'Untitled canvas'}</option>)}
        </select></Field>
        <Button tone="white" disabled={!!source && !selected} onClick={() => join(crypto.randomUUID(), selected ?? { id: '', name: 'Shared canvas', nodes: [], edges: [], updatedAt: Date.now() })}><Plus size={16} />Start room</Button>
        {!relay&&typeof SharedWorker!=='undefined'&&<Button tone="lime" disabled={!!source&&!selected} onClick={()=>join('host-'+crypto.randomUUID(),selected??{id:'',name:'Shared canvas',nodes:[],edges:[],updatedAt:Date.now()})}>Host private room</Button>}
        {!relay&&<p className="small dim">In a private room, open Access to share the code and approve each tab. Keep the host open and save versions as you go.</p>}
      </article>
      <article className="stack"><Users size={24} /><h2>Join a room</h2>
        <Field label="Room code"><input className="input" autoComplete="off" value={code} placeholder="Paste a code" onChange={e => input(e.target.value.trim())} /></Field>
        <Button tone="lime" disabled={privateCode(code) ? relay || typeof SharedWorker==='undefined' : !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(code) || (useRelay && !relay)} onClick={() => join(code)}><Link2 size={16} />Join room</Button>
      </article>
    </div>
    <div className="canvas-privacy small"><LockKeyhole size={16} /><p>Editors see your display name and pointer. In ordinary rooms everyone with the code on this connection can edit the title, text, settings and wiring. Private rooms need host approval. Files and results stay local. Each person runs their own boxes.</p></div>
  </div></div>;
}
const codeName = () => crypto.randomUUID().slice(0, 4);
