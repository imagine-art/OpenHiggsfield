import type { IncomingMessage, ServerResponse } from 'node:http';
import type { bridge } from './bridge.ts';
import { tools, validInput } from './mcp.ts';
import { requiredScopes } from './mcp-tools.ts';

/** The helper authenticates clients and enforces request size before dispatch. Only
 * the same-origin browser ticket may change scopes or issue a fresh client token. */
export async function mcpApi(req: IncomingMessage, res: ServerResponse, mcp: ReturnType<typeof bridge>, data: string) {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  function send(value: unknown, status = 200) {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(value));
  }
  let args: unknown;
  try { args = JSON.parse(data); }
  catch { return send({ error: 'Send a JSON object.' }, 400); }
  if (path === '/api/mcp/access') {
    if (req.headers.authorization !== 'Bearer ' + mcp.setup.ticket) return send({ error: 'Open the local studio.' }, 401);
    if (!mcp.access(args)) return send({ error: 'Access changed. Check the current permissions and try again.' }, 409);
    return send(mcp.setup);
  }
  if (req.headers.authorization !== 'Bearer ' + mcp.setup.token || !mcp.setup.enabled) {
    return send({ error: 'Reconnect on the MCP page.' }, 401);
  }
  if (path === '/api/v1/tools') {
    const access = mcp.permissions();
    return send({ connected: access.connected, scopes: access.scopes,
      tools: tools.map(t => ({ ...t, enabled: access.tools.includes(t.name), permissions: requiredScopes(t.name) })) });
  }
  const tool = tools.find(t => path === '/api/v1/tools/' + t.name);
  if (!tool) return send({ error: 'Choose a tool from /api/v1/tools.' }, 404);
  if (!validInput(tool, args)) return send({ error: 'Check the fields for this tool in /api/v1/tools.' }, 400);
  if (!requiredScopes(tool.name, args).every(scope => mcp.setup.scopes.includes(scope))) {
    return send({ error: 'Access denied. Review permissions on the MCP page.' }, 403);
  }
  const control = new AbortController();
  res.once('close', () => control.abort());
  const result = await mcp.call(tool.name, args, control.signal);
  if (control.signal.aborted) return;
  if (result.isError) return send({ error: result.text }, 422);
  let value: unknown;
  try { value = JSON.parse(result.text); }
  catch { value = { text: result.text }; }
  return send(value);
}
