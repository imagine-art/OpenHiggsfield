import type { IncomingHttpHeaders } from 'node:http';
import { toolList, toolOutput } from './mcp-tools.ts';

const current = '2026-07-28';
const legacy = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const supportedVersions = [current, ...legacy];
const serverInfo = { name: 'OpenHiggsfield', version: '0.1.0' };
const capabilities = { tools: {} };
export const LIMIT = 65536;
export const OFFLINE = 'Open OpenHiggsfield in the browser first';
export interface Answer { text: string; isError: boolean }
export type Call = (name: string, args: Record<string, unknown>, signal: AbortSignal) => Promise<Answer>;
export const object = (x: unknown): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x));

interface Field { type: string; enum?: string[]; minimum?: number; maximum?: number; maxLength?: number; minLength?: number }
const word = { type: 'string', minLength: 1, maxLength: 256 };
const paragraph = { ...word, maxLength: 16000 };
const page = { offset: { type: 'integer', minimum: 0, maximum: 10000000 } };
const generation = { prompt: paragraph, model: word, provider: word, aspect: word, from: word };
const tool = (name: string, description: string, properties: Record<string, Field>, required: string[] = []) =>
  ({ name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false } });
const seconds = { type: 'integer', minimum: 1, maximum: 600 };
const job = { jobId: word };
export const tools = toolList([
  tool('list_projects', 'List film IDs and titles. Pass nextOffset as offset for more.', page),
  tool('read_project', 'Read a film and its shots. Pass nextOffset as offset for more shots.', { projectId: word, ...page }, ['projectId']),
  tool('create_project', 'Save a film from a scene, one shot per sentence.', { title: word, scene: paragraph, look: paragraph, aspect: word }, ['title', 'scene']),
  tool('change_shot', 'Edit one shot. Supply at least one change. Use a camera move ID for move.', { projectId: word, shotId: word, title: word, action: paragraph, durationSec: { type: 'number', minimum: 1, maximum: 60 }, framing: { ...word, enum: ['wide', 'medium', 'close-up', 'insert'] }, move: word }, ['projectId', 'shotId']),
  tool('list_library', 'List creations and job IDs, newest first. Pass nextOffset as offset for more.', page),
  tool('list_models', 'List connected models. Pass nextOffset as offset for more.', { ...page, kind: { ...word, enum: ['image', 'video', 'audio', 'text'] } }),
  tool('make_image', 'Start one picture. May cost money. Optional model ID and source picture ID (from). Returns a job ID.', generation, ['prompt']),
  tool('make_video', 'Start one clip. May cost money. Optional model ID and first picture ID (from). Returns a job ID.', { ...generation, seconds }, ['prompt']),
  tool('check_job', 'Check a generation by job ID.', { jobId: word }, ['jobId']),
  tool('open', 'Show a project, timeline or finished creation by ID in the browser.', { id: word }, ['id']),
  tool('list_access', 'Show allowed operations and whether a studio page is connected.', {}),
  tool('estimate_cost', 'Check a picture or clip before requesting generation. Prices use the rates you set. A missing price means unknown.', { ...generation, seconds, kind: { ...word, enum: ['image', 'video'] } }, ['kind', 'prompt']),
  tool('resume_job', 'Resume checking an accepted job without starting another generation.', job, ['jobId']),
  tool('stop_job', 'Stop waiting for a job in this tab. A provider may continue charging.', job, ['jobId']),
  tool('get_result', 'Read a finished file in base64 chunks. Pass nextOffset as offset until it is absent.', { ...job, offset: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } }, ['jobId']),
  tool('list_memories', 'Read preferences shared with the studio assistant.', page),
  tool('save_memory', 'Save a shared preference. Supply its ID to replace an existing one. Confirm with the user first.', { id: word, text: { ...word, maxLength: 500 } }, ['text']),
  tool('delete_memory', 'Forget a shared preference by ID. Confirm with the user first.', { id: word }, ['id']),
  tool('list_timelines', 'List saved edits with duration and clip count. Use open to work on multitrack edits marked summaryOnly.', page),
  tool('read_timeline', 'List picture and audio clips in a saved edit. Multitrack edits return a summary only.', { id: word, ...page }, ['id']),
  tool('trim_clip', 'Save a new edit with this clip trimmed. Requires a clip ID from read_timeline and summaryOnly false. Start and duration are in seconds relative to the source. The original edit stays available.', {
    id: word, clipId: word, start: { type: 'number', minimum: 0, maximum: 86400 },
    durationSec: { type: 'number', minimum: 0.2, maximum: 86400 },
  }, ['id', 'clipId', 'start', 'durationSec']),
  tool('open_layers', 'Load a library picture into Layers for editing.', { id: word }, ['id']),
  tool('open_music', 'Open the music composer for model selection and review. Does not submit a job.', {}),
  tool('open_3d', 'Load a library picture in the 3D workshop.', { id: word }, ['id']),
]);
function invalid(fields: Record<string, Field>, args: Record<string, unknown>) {
  for (const [key, value] of Object.entries(args)) {
    const f = fields[key]; if (!Object.hasOwn(fields, key) || !f) return true;
    if (f.type === 'string') {
      if (typeof value !== 'string' || !value.trim() || value.length > f.maxLength! || (f.enum && !f.enum.includes(value))) return true;
    } else if (typeof value !== 'number' || !Number.isFinite(value) || (f.type === 'integer' && !Number.isInteger(value)) || value < f.minimum! || value > f.maximum!) return true;
  }
  return false;
}
export function validInput(spec: typeof tools[number], args: unknown): args is Record<string, unknown> {
  const { required, properties } = spec.inputSchema;
  return object(args) && required.every(key => Object.hasOwn(args, key)) && !invalid(properties, args);
}

type Id = number | string | null;
export const failure = (id: Id, code: number, message: string, status = 400, data?: unknown) =>
  ({ status, body: { jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } } });
const identity = (x: unknown) => object(x) && typeof x.name === 'string' && typeof x.version === 'string';
function decoded(name: string | string[] | undefined) {
  if (typeof name !== 'string') return undefined;
  const encoded = /^=\?base64\?(.+)\?=$/.exec(name)?.[1]; if (!encoded) return name;
  const bytes = Buffer.from(encoded, 'base64'); return bytes.toString('base64') === encoded ? bytes.toString() : undefined;
}

/** Stateless JSON replies. Modern clients send metadata per request. Older ones use initialize. */
export async function rpc(line: string, call: Call, signal: AbortSignal, headers?: IncomingHttpHeaders) {
  let req: unknown;
  try { req = JSON.parse(line); } catch { return failure(null, -32700, 'Parse error'); }
  if (!object(req) || req.jsonrpc !== '2.0' || typeof req.method !== 'string' || ('id' in req && typeof req.id !== 'string' && !Number.isSafeInteger(req.id))) return failure(null, -32600, 'Invalid request');
  const { method, params = {} } = req; const id = req.id as Id;
  if (!('id' in req)) return { status: 202, body: undefined };
  const bad = () => failure(id, -32602, 'Invalid params');
  if (!object(params) || ('_meta' in params && !object(params._meta))) return bad();
  const meta = object(params._meta) ? params._meta : {};
  const version = meta['io.modelcontextprotocol/protocolVersion'];
  const header = headers?.['mcp-protocol-version'];
  const modern = version !== undefined || header === current || method === 'server/discover';
  const unsupported = (requested: string) => failure(id, -32022, 'Unsupported protocol version', 400, { supported: supportedVersions, requested });
  if (modern) {
    if (typeof version !== 'string') return bad();
    if (headers && (header !== version || headers['mcp-method'] !== method || (method === 'tools/call' && decoded(headers['mcp-name']) !== params.name))) return failure(id, -32020, 'Header mismatch');
    if (version !== current) return unsupported(version);
    if (!object(meta['io.modelcontextprotocol/clientCapabilities']) || ('io.modelcontextprotocol/clientInfo' in meta && !identity(meta['io.modelcontextprotocol/clientInfo']))) return bad();
  } else if (header !== undefined && !legacy.includes(String(header))) return unsupported(String(header));
  const ok = (value: object) => ({ status: 200, body: { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo }, ...value } : value } });
  if (method === 'initialize' && !modern) {
    const v = params.protocolVersion; if (typeof v !== 'string' || !identity(params.clientInfo) || !object(params.capabilities)) return bad();
    return ok({ protocolVersion: legacy.includes(v) ? v : legacy[0], capabilities, serverInfo,
      instructions: 'Check list_access and list_models before making media. Ask the user to review estimate_cost first. Use check_job to follow a job. Never submit a duplicate to resume it.' });
  }
  if (method === 'server/discover') return ok({ supportedVersions, capabilities });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return 'cursor' in params ? bad() : ok({ tools });
  if (method !== 'tools/call') return failure(id, -32601, 'Method not found', modern ? 404 : 200);
  const spec = tools.find((t) => t.name === params.name); const args = params.arguments === undefined ? {} : params.arguments;
  if (typeof params.name !== 'string' || !object(args)) return bad();
  if (!spec) return failure(id, -32602, 'Unknown tool', 200);
  const result = (answer: Answer) => ok(toolOutput(answer));
  if (!validInput(spec, args)) return result({ text: 'Check the required fields and values in tools/list.', isError: true });
  try { return result(await call(spec.name, args, signal)); } catch { return failure(id, -32603, 'Internal error', 500); }
}
