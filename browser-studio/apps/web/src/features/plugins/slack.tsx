import { Button, Dialog, Field } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import type { Artwork } from './render.ts';
import { localEndpoint } from './local.ts';

interface Channel { id:string; name:string }
interface Message { ts:string; text:string }
interface Reply {
  team?:string; user?:string; channels?:Channel[]; cursor?:string; messages?:Message[];
  file?:string; revoked?:boolean; removed?:boolean; error?:string;
}

export function Slack({art}:{art?:Artwork}) {
  const [token,enter] = useState('');
  const [name,connect] = useState('');
  const [channels,list] = useState<Channel[]>([]);
  const [cursor,more] = useState('');
  const [channel,choose] = useState<Channel>();
  const [messages,show] = useState<Message[]>();
  const [thread,reply] = useState<Message>();
  const [busy,tell] = useState('');
  const [warning,warn] = useState('');
  const [uploads,save] = useState<{file:string;channel:string}[]>([]);
  const [pending,review] = useState<Artwork>();
  const [note,say] = useState('');
  const active = useRef<AbortController>(undefined);
  const endpoint = localEndpoint('slack');
  useEffect(()=>()=>active.current?.abort(),[]);
  function reset(message:string) {
    active.current?.abort();
    connect(''); enter(''); choose(undefined); list([]); more(''); show(undefined); reply(undefined);
    review(undefined); save([]); warn(''); tell(''); say(message);
  }
  async function run(label:string, action:string, fields:Record<string,unknown>, done:(response:Reply)=>void) {
    if (busy || active.current || !endpoint) return;
    const cancel = new AbortController();
    active.current=cancel;
    tell(label); warn('');say('');
    try {
      const res = await fetch(endpoint,{
        method:'POST', redirect:'error', cache:'no-store', signal:AbortSignal.any([cancel.signal, AbortSignal.timeout(50_000)]), referrerPolicy:'strict-origin',
        headers:{'content-type':'application/json',authorization:'Bearer '+token.trim()},
        body:JSON.stringify({action,...fields}),
      });
      const result = await res.json() as Reply;
      if (cancel.signal.aborted) return;
      if (result.error?.startsWith('Slack disconnected.')) { reset(result.error); return; }
      if (!res.ok || result.error) throw Error(result.error || 'Slack did not answer. Start the local studio and reconnect.');
      done(result);
    } catch(e) {
      if (!cancel.signal.aborted) warn(e instanceof TypeError || e instanceof SyntaxError || e instanceof DOMException ?
        'Open the studio from the local helper and try again. Check Slack before repeating a share.' : (e as Error).message);
    } finally {
      if (active.current===cancel) {active.current=undefined;tell('');}
    }
  }
  const getChannels = () => run('Loading channels…','channels',{cursor},result=>{
    if (!cursor) { choose(undefined); show(undefined); reply(undefined); }
    list(items=>cursor ? items.concat(result.channels??[]) : result.channels??[]);
    more(result.cursor || '');
    if (!result.channels?.length && !cursor && !result.cursor) say('Invite your bot to a public channel and load the list again.');
  });
  return <section className="panel stack ph-slack" aria-label="Slack sharing">
    <h2>Slack sharing</h2>
    {!endpoint ? <p>Open the local studio with the helper to connect Slack. You can still download the picture.</p>
    : !name ? <>
      <p>Connect a Slack bot to choose one of its public channels. Its access lasts until you leave this page.</p>
      <details><summary>Advanced · Connect your Slack app</summary>
        <p>In <a target="_blank" rel="noreferrer" href="https://api.slack.com/apps">your Slack app</a>, open OAuth &amp; Permissions. Add <code>channels:read</code> and <code>files:write</code> for the bot. Add <code>channels:history</code> for thread replies. Reinstall the app and invite the bot to your channel.</p>
        <Field label="Bot token"><input className="input" type="password" autoComplete="off" value={token}
          onChange={event=>enter(event.target.value)} disabled={!!busy} spellCheck={false}/></Field>
        <Button disabled={!token.trim() || !!busy} onClick={()=>void run('Verifying access…','connect',{},result=>{
          if(result.team && result.user) connect(result.team+' · '+result.user);
        })}>Connect Slack</Button>
      </details>
    </> : <>
      <strong>{name}</strong>
      <fieldset className="stack" disabled={!!busy}>
        <Button onClick={()=>void getChannels()}>{cursor?'More channels':channels.length?'Reload channels':'Choose a channel'}</Button>
        {!!channels.length && <Field label="Channel"><select className="input" value={channel?.id || ''} onChange={event=>{
          choose(channels.find(c=>c.id===event.target.value)); show(undefined);reply(undefined);say('');
        }}><option value="">Select a public channel</option>{channels.map(c=><option key={c.id} value={c.id}>#{c.name}</option>)}</select></Field>}
        {channel && <>
          <Button onClick={()=>void run('Loading messages…','read',{channel:channel.id},result=>{
            show(result.messages ?? []); reply(undefined);
          })}>Read recent messages to reply</Button>
          {messages && (messages.length ? <Field label="Post to"><select className="input" value={thread?.ts || ''} onChange={event=>reply(messages.find(m=>m.ts===event.target.value))}>
            <option value="">Channel</option>{messages.map(m=><option key={m.ts} value={m.ts}>{m.text.slice(0,80)}</option>)}
          </select></Field> : <p>No recent messages with text. You can post in the channel.</p>)}
          {thread && <blockquote>{thread.text}</blockquote>}
          <Button tone="lime" disabled={!art} onClick={()=>review(art)}>Review picture for #{channel.name}</Button>
        </>}
        {uploads.map(({file,channel})=><Button key={file} onClick={()=>{
          if (confirm('Permanently remove this shared picture from Slack?')) void run('Removing picture…','undo',{file,confirm:true},()=>{
            save(items=>items.filter(item=>item.file!==file)); say('Slack removed the picture.');
          });
        }}>Undo upload to #{channel}</Button>)}
        <div className="row wrap">
          <Button size="small" onClick={()=>reset('Disconnected. This Slack app remains installed.')}>Disconnect</Button>
          <Button size="small" tone="line" onClick={()=>{
            if (confirm('Revoke this Slack bot token everywhere? Other integrations using it will stop working.')) void run('Revoking…','revoke',{confirm:true},()=>reset('Slack revoked the bot token.'));
          }}>Revoke in Slack</Button>
        </div>
      </fieldset>
      <Dialog open={!!pending} onClose={()=>review(undefined)} title={'Share to #'+channel?.name}>
        {pending && channel && <div className="stack">
          <p>{name} · {thread ? 'Reply to this message' : 'New channel post'}</p>
          {thread && <blockquote>{thread.text}</blockquote>}
          <img alt="Picture to share" src={pending.preview.toDataURL('image/png')}/>
          <p>Anyone in this channel can save a copy. Only this picture will be sent.</p>
          <Button tone="lime" onClick={()=>{
            review(undefined);
            void run('Sharing picture…','send',{channel:channel.id,thread:thread?.ts,confirm:true,picture:pending.preview.toDataURL('image/png').split(',')[1]},result=>{
              if (!result.file) { warn('Check Slack before sending again.'); return; }
              save(items=>[{file:result.file!,channel:channel.name},...items]);say('Picture shared to #'+channel.name+'.');
            });
          }}>Send picture</Button>
          <Button onClick={()=>review(undefined)}>Cancel</Button>
        </div>}
      </Dialog>
    </>}
    {busy && <div className="row wrap">
      <p role="status">{busy}</p>
      <Button size="small" onClick={()=>{
        active.current?.abort();
        warn('Stopped waiting. Check Slack before repeating a share, removal or token change.');
      }}>Stop waiting</Button>
    </div>}
    {note && <p role="status">{note}</p>}
    {warning && <p role="alert">{warning}</p>}
  </section>;
}
