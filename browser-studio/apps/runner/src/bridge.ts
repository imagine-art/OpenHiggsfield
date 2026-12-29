import { randomBytes, randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { object, OFFLINE, tools, type Answer, type Call } from './mcp.ts';
import { requiredScopes, scopes, type Scope } from './mcp-tools.ts';

const secret = () => randomBytes(32).toString('hex');
const error = (text: string): Answer => ({ text, isError: true });

/** Each call goes to exactly one tab. Never reassign a lost call, even if a new page connects. */
export function bridge(timeout = 90000) {
  const setup = {
    token: secret(), ticket: secret(), command: process.execPath,
    script: fileURLToPath(new URL('./stdio.ts', import.meta.url)),
    cli: fileURLToPath(new URL('./cli.ts', import.meta.url)),
    enabled: true, revision: 0, scopes: ['read', 'edit', 'generate'] as Scope[],
  };
  const pages = new Set<ServerResponse>();
  const waiting = new Map<string, { page: ServerResponse; finish: (value: Answer) => void; cancel: () => void; needs: Scope[] }>();
  const allowed = (needs: Scope[]) => setup.enabled && needs.every(scope => setup.scopes.includes(scope));
  const permissions = () => ({
    connected: pages.size > 0, scopes: setup.scopes,
    tools: tools.filter(t => allowed(requiredScopes(t.name))).map(t => t.name),
  });
  // Only the private bridge ticket can change access. A stale tab cannot restore a revoked scope.
  function access(value: unknown) {
    if (!object(value) || typeof value.enabled !== 'boolean' || value.revision !== setup.revision ||
        !Array.isArray(value.scopes) || !value.scopes.every(s => scopes.includes(s))) return false;
    if (value.enabled !== setup.enabled) setup.token = secret();
    setup.enabled = value.enabled;
    setup.scopes = [...new Set<Scope>(value.scopes)];
    setup.revision++;
    for (const task of waiting.values()) if (!allowed(task.needs)) task.cancel();
    const { enabled, revision, token } = setup;
    const update = { access: { enabled, revision, token, scopes: setup.scopes } };
    for (const page of pages) page.write(`data: ${JSON.stringify(update)}\n\n`);
    return true;
  }
  function connect(page: ServerResponse) {
    page.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    pages.add(page); page.write(': ready\n\n');
    const timer = setInterval(() => page.write(': alive\n\n'), 15000);
    page.once('close', () => {
      clearInterval(timer); pages.delete(page);
      for (const task of waiting.values()) if (task.page === page) task.finish(error('The page closed. Check the library before trying again.'));
    });
  }
  const call: Call = async (name, args, signal) => {
    const needs = requiredScopes(name, args);
    if (!allowed(needs)) return error('Access denied. Review the permissions on the MCP page.');
    if (name === 'list_access') return { text: JSON.stringify(permissions()), isError: false };
    const page = [...pages].at(-1); if (!page) return error(OFFLINE);
    if (waiting.size >= 16 || page.writableNeedDrain) return error('The page is busy. Wait for the other calls.');
    if (signal.aborted) return error('Stopped.');
    const id = randomUUID();
    return new Promise<Answer>((resolve) => {
      const finish = (value: Answer) => { waiting.delete(id); clearTimeout(timer); signal.removeEventListener('abort', cancel); resolve(value); };
      const cancel = () => { page.write(`data: ${JSON.stringify({ cancel: id })}\n\n`); finish(error('No reply. Check the library before trying again.')); };
      const timer = setTimeout(cancel, timeout); signal.addEventListener('abort', cancel, { once: true });
      waiting.set(id, { page, finish, cancel, needs }); page.write(`data: ${JSON.stringify({ id, name, args, needs, expires: Date.now() + timeout })}\n\n`);
    });
  };
  function reply(value: unknown) {
    if (!object(value) || typeof value.id !== 'string' || typeof value.text !== 'string' || typeof value.isError !== 'boolean') return false;
    const task = waiting.get(value.id); if (!task) return false;
    task.finish({ text: value.text, isError: value.isError }); return true;
  }
  return { setup, connect, call, reply, access, permissions };
}
