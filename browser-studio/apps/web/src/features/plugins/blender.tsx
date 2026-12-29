import { Button, Field } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { save } from '../../kit/media.ts';
import type { Artwork } from './render.ts';
import { packageArtwork } from './download.ts';
import { localEndpoint } from './local.ts';
import addon from './studio_artwork.py?raw';

interface Status {
  stage:'waiting'|'connected'|'approved'|'taken'|'imported'|'failed';
  expires:number; anchor?:string; version?:string;
}
interface Pair {ticket:string;code:string;expires:number}

async function request<T>(action:string, ticket?:string, file?:Blob):Promise<T> {
  const endpoint=localEndpoint('blender');
  if (!endpoint) throw Error('Open the local studio to connect Blender.');
  const result=await fetch(endpoint+'?action='+action,{
    method:'POST',redirect:'error',cache:'no-store',referrerPolicy:'strict-origin',
    body:file || '{}',keepalive:action==='close',signal:AbortSignal.timeout(12_000),
    headers:{'content-type':file?'application/octet-stream':'application/json',...(ticket?{authorization:'Bearer '+ticket}:{})},
  });
  const response=await result.json() as T & {error?:string};
  if (!result.ok) throw Error(response.error || 'The local studio did not answer.');
  return response;
}
function explain(error:unknown) {
  return error instanceof TypeError || error instanceof SyntaxError || error instanceof DOMException ?
    'The helper did not respond. Check Blender before reconnecting, or use the file download.' : (error as Error).message;
}
export function Blender({art}:{art?:Artwork}) {
  const [pair,link]=useState<Pair>();
  const [status,show]=useState<Status>();
  const [busy,tell]=useState('');
  const [warning,warn]=useState('');
  const [approved,remember]=useState<Artwork>();
  const alive=useRef(false);
  const endpoint=localEndpoint('blender');
  const secret=pair && endpoint ? (new URL(endpoint).port || '80')+'.'+pair.code : '';
  const stage=status?.stage;
  const done=stage==='failed' || stage==='imported';
  useEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false;};
  },[]);
  useEffect(()=>{
    if(!pair) return;
    let current=true;
    let timer:number;
    async function poll(ticket:string) {
      try {
        const next=await request<Status>('status',ticket);
        if(!current) return;
        show(next);
        if(next.stage!=='imported' && next.stage!=='failed') timer=window.setTimeout(()=>void poll(ticket),1500);
      } catch(error) {
        if(current) {warn(explain(error));link(undefined);show(undefined);remember(undefined);}
      }
    }
    const close=()=>{void Promise.allSettled([request('close',pair.ticket)]);}; // Blender also ends unused links itself.
    void poll(pair.ticket);
    window.addEventListener('pagehide',close);
    return ()=>{current=false;clearTimeout(timer);window.removeEventListener('pagehide',close);close();};
  },[pair]);

  async function open() {
    tell('Creating a connection…');warn('');
    try {
      const next=await request<Pair>('open');
      if(!alive.current) {void Promise.allSettled([request('close',next.ticket)]);return;}
      link(next);show({stage:'waiting',expires:next.expires});remember(undefined);
    } catch(error) {warn(explain(error));}
    finally {tell('');}
  }
  async function approve() {
    if(!art || !pair || !status || busy) return;
    tell('Preparing artwork…');warn('');
    try {
      const [file]=await packageArtwork(art);
      if(!alive.current) return;
      await request('approve',pair.ticket,file);
      remember(art);
      show({...status,stage:'approved'});
    } catch(error) {warn(explain(error));}
    finally {tell('');}
  }
  async function close() {
    if(!pair || busy) return;
    tell('Disconnecting…');warn('');
    try {
      await request('close',pair.ticket);
      link(undefined);show(undefined);remember(undefined);
    } catch(error) {warn(explain(error));}
    finally {tell('');}
  }
  return <section className="ph-guide stack" aria-label="Blender connection">
    <h2>Send to open scene</h2>
    <p>Install the add-on in Blender 4 or later. Open the Studio tab in the 3D view sidebar, then pair the two apps on this computer.</p>
    <div className="row wrap">
      <Button size="small" onClick={()=>save(new Blob([addon],{type:'text/plain'}),'studio_artwork.py')}>Download add-on</Button>
      {!pair && endpoint && <Button size="small" disabled={!!busy} onClick={()=>void open()}>Pair Blender</Button>}
    </div>
    {!endpoint && <p className="dim">Live connections need the local studio helper. You can still download the model.</p>}
    <details>
      <summary>Advanced · Install the add-on</summary>
      <p>In Blender Preferences → Add-ons, choose Install from Disk, select <code>studio_artwork.py</code> and enable Studio Artwork. If Blender is offline, use the model download.</p>
    </details>
    {pair && status && <>
      {stage==='waiting' ? <>
        <p>Paste the code into Blender and connect at the cursor or selected object. Only the Blender version and the anchor name are shared with the studio.</p>
        <Button disabled={!!busy} onClick={async()=>{
          try {await navigator.clipboard.writeText(secret);tell('');warn('');}
          catch {warn('Open Advanced below and copy the pairing code.');}
        }}>Copy pairing code</Button>
        <details><summary>Advanced · Pair by hand</summary>
          <Field label="Pairing code"><input readOnly className="input" value={secret} onFocus={e=>e.target.select()}/></Field>
        </details>
      </> : <strong>Blender {status.version} · {status.anchor}</strong>}
      {stage==='connected' && <>
        <p>Approve the visible artwork once. The add-on will place its planes at this anchor when you import in Blender.</p>
        <Button tone="lime" disabled={!art || !!busy} onClick={()=>void approve()}>Approve one import</Button>
      </>}
      {stage==='approved' && <p>In Blender, choose Import approved artwork. {approved && approved!==art && 'The earlier version is still selected. Disconnect to cancel it.'}</p>}
      {stage==='taken' && <p>Blender received the file. Waiting for the result…</p>}
      {stage==='imported' && <p role="status">Blender added your artwork. Use Undo in Blender to remove the planes.</p>}
      {stage==='failed' && <p role="alert">Blender could not finish the import. Check its message and use the file download.</p>}
      {!done && <p className="dim">Access ends at {new Date(pair.expires).toLocaleTimeString()} or when you leave this page. Disconnecting stops unclaimed transfers.</p>}
      <Button disabled={!!busy} onClick={()=>void close()}>{done?'Close transfer':'Disconnect Blender'}</Button>
    </>}
    {busy && <p role="status">{busy}</p>}
    {warning && <p role="alert">{warning}</p>}
  </section>;
}
