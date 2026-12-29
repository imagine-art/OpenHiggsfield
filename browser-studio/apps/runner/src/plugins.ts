// Adapted from slackapi/node-slack-sdk d1ef38fe73a2080506bfab7adb8753aae8ff7d60,
// packages/web-api/src/WebClient.ts filesUploadV2. MIT, see plugins.LICENSE.txt.
// Only one reviewed PNG per call. No token storage, general proxy or retries of uploads.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { blenderRequest } from './plugins-blender.ts';

class Denied extends Error {}
type Params = Record<string, unknown>;
const channelPattern = /^[CG][A-Z0-9]{5,20}$/;
const filePattern = /^F[A-Z0-9]{5,20}$/;
const authorizations = new Set(['invalid_auth', 'token_revoked', 'account_inactive', 'token_expired', 'not_authed']);
export async function slackAction(ask: Params, auth: string, get: typeof fetch, signal: AbortSignal) {
  if (!/^Bearer xoxb-[A-Za-z0-9._-]{10,300}$/.test(auth)) throw new Denied('Use a Slack bot token from your own workspace.');
  const api = async (method: string, fields: Record<string, string> = {}) => {
    const response = await get('https://slack.com/api/' + method, {
      method:'POST', headers:{authorization:auth}, body:new URLSearchParams(fields), signal, redirect:'error',
    });
    if (response.status === 429) throw new Denied('Slack needs a break. Wait a minute before trying again.');
    if (!response.ok) throw Error();
    const result = await response.json() as {
      ok:boolean; error?:string; team?:string; user?:string; revoked?:boolean;
      channels?:Array<{id:string;name:string}>; response_metadata?:{next_cursor:string};
      messages?: Array<{text?:string;ts:string;thread_ts?:string}>;
      file_id?:string; upload_url?:string; files?:Array<{id:string}>;
    };
    if (!result.ok) {
      if (authorizations.has(result.error ?? '')) throw new Denied('Slack disconnected. Check your bot token and reconnect.');
      if (result.error === 'missing_scope') throw new Denied('Slack needs more permission. Check the permissions in Advanced and reinstall your Slack app.');
      if (result.error === 'not_in_channel' || result.error === 'channel_not_found') throw new Denied('Invite the bot to this channel, then reconnect.');
      throw new Denied('Slack declined the request. Check your bot permissions and the selected channel.');
    }
    return result;
  };
  if (ask.action === 'connect') {
    const {team, user} = await api('auth.test');
    if (!team || !user) throw new Denied('Use a bot installed in one Slack workspace.');
    return {team, user};
  }
  if (ask.action === 'revoke' && ask.confirm === true) {
    const {revoked} = await api('auth.revoke');
    if (!revoked) throw new Denied('Slack could not revoke access. Remove this app in Slack settings.');
    return {revoked};
  }
  if (ask.action === 'channels') {
    const cursor = typeof ask.cursor === 'string' ? ask.cursor.slice(0,512) : '';
    const result = await api('users.conversations',{types:'public_channel',exclude_archived:'true',limit:'100', ...(cursor ? {cursor} : {})});
    return {channels:result.channels?.filter(c=>channelPattern.test(c.id)).map(({id,name})=>({id,name})) ?? [],
      cursor:result.response_metadata?.next_cursor || ''};
  }
  if (ask.action === 'undo' && ask.confirm === true && typeof ask.file === 'string' && filePattern.test(ask.file)) {
    await api('files.delete',{file:ask.file});
    return {removed:true};
  }
  if (typeof ask.channel !== 'string' || !channelPattern.test(ask.channel)) throw new Denied('Choose a Slack channel.');
  if (ask.action === 'read') {
    const result = await api('conversations.history',{channel:ask.channel,limit:'15'});
    return {messages:result.messages?.filter(m=>m.text && (!m.thread_ts || m.thread_ts === m.ts))
      .map(m=>({text:m.text!.slice(0,500), ts:m.ts})) ?? []};
  }
  if (ask.action !== 'send' || ask.confirm !== true || typeof ask.picture !== 'string'
    || !/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(ask.picture) || ask.picture.length > 16_000_000) {
    throw new Denied('Review the picture before sharing.');
  }
  const thread = typeof ask.thread === 'string' ? ask.thread : '';
  if (thread && !/^\d{9,12}\.\d{6}$/.test(thread)) throw new Denied('Choose the conversation again.');
  const bytes = Buffer.from(ask.picture,'base64');
  const {file_id, upload_url} = await api('files.getUploadURLExternal', {filename:'Studio.png', length:String(bytes.length)});
  if (!upload_url || !file_id || !filePattern.test(file_id)) throw Error();
  const url = new URL(upload_url);
  if (url.origin !== 'https://files.slack.com' || url.username || url.password || !url.pathname.startsWith('/upload/')) throw Error();
  const upload = await get(url,{method:'POST', body:new Uint8Array(bytes), redirect:'error', signal,
    headers:{'content-type':'application/octet-stream'}});
  if (!upload.ok) throw Error();
  const posted = await api('files.completeUploadExternal', {
    files: JSON.stringify([{id:file_id, title:'Studio picture'}]),channel_id:ask.channel, ...(thread ? {thread_ts:thread} : {}),
  });
  if (!posted.files?.some(f=>f.id===file_id)) throw Error();
  return {file:file_id};
}
export async function pluginRequest(req: IncomingMessage,res:ServerResponse,dev:boolean | undefined,get:typeof fetch) {
  const reply = (status:number,result:unknown) => {
    if (res.destroyed) return;
    res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'}); res.end(JSON.stringify(result));
  };
  const local = 'http://' + req.headers.host;
  const origin = req.headers.origin ?? '';
  const studio = (origin === local && Number(new URL(local).port || 80) === req.socket.localPort)
    || (!!dev && /^http:\/\/(localhost|127\.0\.0\.1):5187$/.test(origin));
  if (new URL(req.url!,'http://localhost').pathname === '/api/plugins/blender') return blenderRequest(req,res,studio);
  if (!studio) return reply(403,{error:'Use the local studio page.'});
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return reply(400,{error:'Use the Slack panel in the studio.'});
  const control = new AbortController();
  res.once('close',()=>control.abort());
  try {
    const parts: Buffer[] = [];
    let length = 0;
    for await (const piece of req) {
      length += piece.length;
      if (length > 16_001_000) return reply(413,{error:'Choose a smaller picture.'});
      parts.push(piece);
    }
    const ask = JSON.parse(Buffer.concat(parts).toString()) as Params;
    return reply(200,await slackAction(ask,req.headers.authorization ?? '',get,AbortSignal.any([control.signal,AbortSignal.timeout(45_000)])));
  } catch (e) {
    if (e instanceof Denied) return reply(400,{error:e.message});
    return reply(502,{error:'Slack did not confirm the request. Check Slack before trying again.'});
  }
}
