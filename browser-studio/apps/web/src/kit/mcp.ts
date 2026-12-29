import { live } from '@openhiggsfield/studio-core';
import { execute } from './mcp-tools.ts';
import { launcher } from './launcher.ts';
export { opened } from './mcp-tools.ts';

export type Scope = 'read' | 'edit' | 'generate' | 'download' | 'memory';
interface Access { enabled: boolean; scopes: Scope[]; revision: number; token: string }
export interface Settings extends Access { command: string; script: string; cli: string; port: string }
export const connection = live<Settings | undefined>(undefined);
let bridgeTicket = '';
const active = new Map<string, { control: AbortController; needs: Scope[] }>();
const port = import.meta.env.DEV ? (import.meta.env.VITE_HELPER_PORT ?? '4747') : location.port || '80';
const base = import.meta.env.DEV ? `http://127.0.0.1:${port}` : location.origin;
const post = (path: string, ticket = '', body = '{}') => fetch(base + '/api/mcp/' + path, {
  method: 'POST', redirect: 'error', cache: 'no-store', referrerPolicy: 'strict-origin', body,
  headers: { 'content-type': 'application/json', ...(ticket ? { authorization: 'Bearer ' + ticket } : {}) },
});
function withdraw(enabled: boolean, scopes: Scope[]) {
  for (const { control, needs } of active.values()) {
    if (!enabled || needs.some(key => !scopes.includes(key))) control.abort();
  }
}
function updateAccess({ enabled, scopes, revision, token }: Access) {
  const now = connection.get();
  if (now && revision > now.revision) {
    withdraw(enabled, scopes);
    connection.set({ ...now, enabled, scopes, revision, token });
  }
}
export async function setAccess(current: Settings, enabled: boolean, scopes: Scope[]) {
  if (!bridgeTicket || current !== connection.get()) throw Error('Check the connection and try again.');
  withdraw(enabled, scopes);
  const ticket = bridgeTicket;
  const response = await post('access', ticket, JSON.stringify({ revision: current.revision, enabled, scopes }));
  if (!response.ok || ticket !== bridgeTicket) throw Error('Permissions changed. Check the current settings and try again.');
  updateAccess(await response.json());
}
export async function requestTool(name: string, body: object, signal: AbortSignal) {
  const current = connection.get();
  if (!current?.enabled) throw Error('Connect the local helper first.');
  const response = await fetch(base + '/api/v1/tools' + (name ? '/' + encodeURIComponent(name) : ''), {
    method: 'POST', cache: 'no-store', redirect: 'error', referrerPolicy: 'strict-origin', signal,
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + current.token },
    body: JSON.stringify(body),
  });
  const value = await response.json();
  if (!response.ok) throw Error(value.error || 'Check your connection and try again.');
  return value;
}

/** Fetch a private SSE stream so the bridge ticket stays out of URLs and logs. */
export async function connectPage() {
  // The packaged launcher serves the model runner only. The MCP bridge lives on the source helper.
  if (launcher) return;
  if (!['localhost', '127.0.0.1'].includes(location.hostname) || location.protocol !== 'http:') return;
  // The local helper serves the app from the root. A static project subpath has no MCP endpoint.
  if (!import.meta.env.DEV && !['/', '/index.html'].includes(location.pathname)) return;
  try {
    const setup = await post('setup'); if (!setup.ok) return;
    const { ticket, token, command, script, cli, scopes = ['read', 'edit', 'generate'], revision = 0, enabled = true } = await setup.json();
    const events = await post('events', ticket); if (!events.ok || !events.body || !events.headers.get('content-type')?.startsWith('text/event-stream')) return;
    bridgeTicket = ticket;
    connection.set({ token, command, script, cli, port, scopes, revision, enabled });
    // Another tab may have changed access between setup and subscribing.
    if (cli) void post('setup').then(async res => {
      if (res.ok) { const latest = await res.json(); if (bridgeTicket === latest.ticket) updateAccess(latest); }
    }).catch(error => console.warn('Could not check for access changes in another tab. Reload this page to see them.', error));
    const reader = events.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      const lines = (rest + value).split('\n'); rest = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const { id, name, args, cancel, expires, access, needs = [] } = JSON.parse(line.slice(6));
        if (access) { updateAccess(access); continue; }
        if (cancel) { active.get(cancel)?.control.abort(); continue; }
        // A sleeping tab can receive a backlog after the helper has already timed out.
        if (Date.now() >= expires) continue;
        const control = new AbortController(); active.set(id, { control, needs });
        void execute(name, args, control.signal, expires).then(async (answer) => {
          if (control.signal.aborted || bridgeTicket !== ticket) return;
          let body = JSON.stringify({ id, ...answer });
          if (new Blob([body]).size > 512000) body = JSON.stringify({ id, isError: true, text: 'Too much text. Read it on the page.' });
          await post('reply', ticket, body);
        }).catch(() => { /* The helper times out an unanswered call. */ }).finally(() => active.delete(id));
      }
    }
  } catch { /* The helper may have stopped. */ }
  finally {
    bridgeTicket = ''; connection.set(undefined); withdraw(false, []); active.clear();
    window.setTimeout(connectPage, 5000);
  }
}
