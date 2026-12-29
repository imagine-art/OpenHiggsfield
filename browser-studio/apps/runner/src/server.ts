/**
 * The local helper. It shows the built page and connects local assistants to the browser. It can also
 * speak with this computer's voices, reach Replicate, and reach ComfyUI without extra settings.
 * The ImagineArt key stays in this process and is usable only by the local studio.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { bridge } from './bridge.ts';
import { createImagineArt } from './imagineart.ts';
import { LIMIT, rpc } from './mcp.ts';
import { mcpApi } from './mcp-api.ts';
import { serveModel3d } from './model3d.ts';
import { fetchProduct } from './product-fetch.ts';
import { pluginRequest } from './plugins.ts';
import { moduleJobs, ModuleError } from './module-jobs.ts';
import type { Speech } from './voices.ts';
import { processVoice, voiceTools } from './voice-tools.ts';

export interface Options { dev?: boolean; folder?: string; speech: Speech; /** Other web pages that may use this helper, such as your own hosted copy. */ origins?: string[]; comfy?: string; fetch?: typeof fetch }
class Refuse extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;
const LOCAL_PAGE = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;
const NAME = /^[A-Za-z0-9][\w.-]{0,99}$/;
/** The only ComfyUI calls the app needs. Installing or deleting things through the helper is not possible. */
const COMFY = /^\/(prompt|queue|interrupt|system_stats|history(\/[\w-]+)?|object_info(\/[\w .()+-]+)?|view|upload\/(image|mask)|models(\/[\w-]+)?)$/;
const REPLICATE = 'https://api.replicate.com/v1';

async function body(req: IncomingMessage, limit: number): Promise<Buffer> { const parts: Buffer[] = []; let size = 0; for await (const part of req) { size += (part as Buffer).length; if (size > limit) throw new Refuse(413, 'That is too large for the helper.'); parts.push(part as Buffer); } return Buffer.concat(parts); }
const json = (res: ServerResponse, value: unknown, status = 200) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(value)); };
/** Which Replicate address a path means. Anything else is refused. */
export function replicatePath(parts: string[], method: string): string | undefined {
  const [kind, a, b, c] = parts; const get = method === 'GET'; const ok = (x: string | undefined) => Boolean(x && NAME.test(x) && !x.includes('..'));
  if (kind === 'collections' && parts.length === 2 && get && ok(a)) return `/collections/${a}`; if (kind === 'models' && parts.length === 3 && get && ok(a) && ok(b)) return `/models/${a}/${b}`;
  if (kind === 'models' && parts.length === 4 && c === 'predictions' && method === 'POST' && ok(a) && ok(b)) return `/models/${a}/${b}/predictions`; if (kind === 'predictions' && parts.length === 2 && get && ok(a)) return `/predictions/${a}`; return undefined;
}
/** Results come from Replicate's own file servers only, so the helper cannot be used to look around a network. */
export function resultAddress(text: string | null): URL | undefined { try { const u = new URL(text ?? ''); return u.protocol === 'https:' && !u.port && !u.username && (u.hostname === 'replicate.delivery' || u.hostname.endsWith('.replicate.delivery')) ? u : undefined; } catch { return undefined; } }

export function createHelper({ folder, dev, speech, origins = [], comfy = 'http://127.0.0.1:8188', fetch: get = fetch }: Options): Server {
  const mcp = bridge();
  const jobs = moduleJobs();
  const imagine = createImagineArt(get);
  async function pass(from: Response, res: ServerResponse) { const type = from.headers.get('content-type') ?? 'application/octet-stream'; const length = from.headers.get('content-length'); res.writeHead(from.status, { 'content-type': type, 'cache-control': 'no-store', ...(length && !from.headers.get('content-encoding') ? { 'content-length': length } : {}) }); if (from.body) await pipeline(Readable.fromWeb(from.body as WebStream), res); else res.end(); }
  async function replicate(req: IncomingMessage, res: ServerResponse, url: URL) {
    const parts = url.pathname.slice('/api/replicate/'.length).split('/').map(decodeURIComponent);
    if (parts[0] === 'file' && parts.length === 1 && req.method === 'GET') { const address = resultAddress(url.searchParams.get('url')); if (!address) throw new Refuse(400, 'Only Replicate result files can be fetched.'); return pass(await get(address, { redirect: 'error' }), res); }
    const path = replicatePath(parts, req.method ?? 'GET'); if (!path) throw new Refuse(404, 'The helper does not know that Replicate call.'); const key = req.headers.authorization; if (!key) throw new Refuse(401, 'Add your Replicate key first.');
    const post = req.method === 'POST'; return pass(await get(REPLICATE + path, { method: post ? 'POST' : 'GET', headers: { authorization: key, ...(post ? { 'content-type': 'application/json' } : {}) }, ...(post ? { body: new Uint8Array(await body(req, 60e6)) } : {}) }), res);
  }
  async function comfyui(req: IncomingMessage, res: ServerResponse, url: URL) {
    const path = decodeURIComponent(url.pathname.slice('/api/comfyui'.length)); if (!COMFY.test(path)) throw new Refuse(404, 'The helper does not pass on that ComfyUI call.'); const post = req.method === 'POST'; const type = req.headers['content-type'];
    const answer = await get(`${comfy.replace(/\/+$/, '')}${encodeURI(path)}${url.search}`, { method: post ? 'POST' : 'GET', redirect: 'error', ...(post ? { headers: type ? { 'content-type': type } : {}, body: new Uint8Array(await body(req, 200e6)) } : {}) }).catch(() => { throw new Refuse(502, `ComfyUI does not answer at ${comfy}. Is it running?`); }); return pass(answer, res);
  }
  async function file(res: ServerResponse, path: string, head: boolean) {
    if (!folder) throw new Refuse(404, 'This helper has no page to show. Run "npm start".'); const full = normalize(join(folder, decodeURIComponent(path))); const at = full.endsWith(sep) ? join(full, 'index.html') : full; if (at !== folder && !at.startsWith(folder + sep)) throw new Refuse(403, 'That is outside the app.');
    // The timeline and the layer editor run in isolated documents within the studio.
    const embedded = path === '/editing-room.html' || path === '/vendor/minipaint/index.html';
    const info = await stat(at).catch(() => undefined); if (!info?.isFile()) throw new Refuse(404, 'Not found.'); res.writeHead(200, { 'content-type': TYPES[extname(at)] ?? 'application/octet-stream', 'content-length': info.size, 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', 'referrer-policy': 'no-referrer', 'x-frame-options': embedded ? 'SAMEORIGIN' : 'DENY' }); if (head) res.end(); else await pipeline(createReadStream(at), res);
  }
  const server = createServer((req, res) => { void (async () => {
    res.setHeader('x-content-type-options', 'nosniff');
    const host = req.headers.host ?? '', origin = req.headers.origin;
    const url = new URL(req.url ?? '/', 'http://localhost'); const path = url.pathname;
    const imagineRoute = path.startsWith('/api/imagineart/');
    if (imagineRoute) {
      const local = 'http://' + host;
      const own = origin === local && LOCAL.test(host) && Number(new URL(local).port || 80) === req.socket.localPort;
      const development = dev && /^http:\/\/(localhost|127\.0\.0\.1):5187$/.test(origin ?? '');
      if (!LOCAL.test(host) || (!own && !development)) return json(res, { message: 'Open the local studio to use ImagineArt.' }, 403);
    }
    if (!LOCAL.test(host)) throw new Refuse(403, 'Open the helper by its local address.');
    if (origin !== undefined) { if (!LOCAL_PAGE.test(origin) && !origins.includes(origin)) throw new Refuse(403, 'That web page may not use this helper.'); res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'origin'); } else if (req.headers['sec-fetch-site'] === 'cross-site' && (req.url?.startsWith('/api/') || req.url?.startsWith('/mcp'))) throw new Refuse(403, 'That web page may not use this helper.');
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-method, mcp-name', 'access-control-allow-private-network': 'true', 'access-control-max-age': '600' }); res.end(); return; }
    if (imagineRoute) {
      const action = path.slice('/api/imagineart/'.length);
      if (url.search || !['connect', 'upload', 'image', 'video', 'status', 'result'].includes(action))
        return json(res, { message: 'Unknown ImagineArt action.' }, 404);
      if (req.method !== 'POST') return json(res, { message: 'Use POST.' }, 405);
      if (req.headers.authorization !== undefined) return json(res, { message: 'Keep your key in the local launcher.' }, 400);
      const type = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() ?? '';
      if (action !== 'upload' && type !== 'application/json') return json(res, { message: 'Send JSON.' }, 415);
      const limit = action === 'upload' ? 100 * 1024 * 1024 : 256_000;
      const abort = new AbortController();
      res.once('close', () => abort.abort());
      try {
        if (Number(req.headers['content-length']) > limit) throw new Refuse(413, 'Request too large.');
        const data = await body(req, limit);
        const response = await imagine(action, data, type, abort.signal);
        if (abort.signal.aborted) return;
        const retry = response.headers.get('retry-after');
        if (retry) res.setHeader('retry-after', retry);
        res.setHeader('content-security-policy', "default-src 'none'");
        await pass(response, res);
      } catch (error) {
        if (abort.signal.aborted) return;
        if (res.headersSent) return res.destroy();
        if (error instanceof Refuse && error.status === 413)
          return json(res, { message: action === 'upload' ? 'Choose a file up to 100 MB.' : 'Send a shorter request.' }, 413);
        return json(res, { message: 'The local app could not complete the ImagineArt request. Check your history before trying again.' }, 502);
      }
      return;
    }
    if (path === '/api/voice-tools' || path.startsWith('/api/modules/')) {
      const local = 'http://' + host;
      const own = origin === local && Number(new URL(local).port || 80) === req.socket.localPort;
      if (!own && !(dev && /^http:\/\/(localhost|127\.0\.0\.1):5187$/.test(origin ?? '')))
        throw new Refuse(403, 'Use the local studio page.');
      if (req.method !== 'POST') throw new Refuse(405, 'Use POST.');
      if (path.startsWith('/api/modules/')) {
        const reply = await jobs.request(req, res, url);
        if (reply) json(res, reply);
        return;
      }
      if (url.search === '?setup') return json(res, await voiceTools());
      const type = req.headers['content-type'] ?? '';
      if (!type.startsWith('multipart/form-data;')) throw new Refuse(415, 'Send a voice recording or a script.');
      const abort = new AbortController();
      res.once('close', () => abort.abort());
      const data = await body(req, 30_000_000);
      const form = await new Response(new Uint8Array(data), {headers:{'content-type':type}}).formData()
        .catch(() => { throw new Refuse(400, 'The recording could not be read. Choose it again.'); });
      const sound = await processVoice(form, abort.signal).catch(e => { throw new Refuse(400, (e as Error).message); });
      if (!abort.signal.aborted) {
        res.writeHead(200, {'content-type':'audio/wav','content-length':sound.length,'cache-control':'no-store'});
        res.end(sound);
      }
      return;
    }
    if (path === '/api/product') {
      const sameSite = origin === 'http://' + host && Number(new URL(origin).port || 80) === req.socket.localPort;
      if (!sameSite && !(dev && /^http:\/\/(localhost|127\.0\.0\.1):5187$/.test(origin ?? ''))) throw new Refuse(403, 'Open the local studio to import a product link.');
      if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') throw new Refuse(400, 'Use the product form.');
      const data = await body(req, 8192);
      const controller = new AbortController();
      res.once('close', () => controller.abort());
      try {
        const input = JSON.parse(data.toString('utf8'));
        if (typeof input.url !== 'string') throw Error();
        const image = input.picture === true;
        const product = await fetchProduct(input.url, image, controller.signal);
        if (!image) return json(res, { html: product.data.toString('utf8'), url: product.url });
        res.writeHead(200, { 'content-type': product.type, 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'" });
        res.end(product.data);
        return;
      } catch {
        throw new Refuse(422, 'The store did not return a usable page or photo. Upload a saved copy or enter the details below.');
      }
    }
    if (path === '/api/model3d') return serveModel3d(req, res, url, Boolean(dev));
    if (path === '/api/plugins/slack' || path === '/api/plugins/blender') return pluginRequest(req, res, dev, get);
    if (path === '/mcp' || path.startsWith('/api/mcp/') || path.startsWith('/api/v1/')) {
      const client = path === '/mcp' || path.startsWith('/api/v1/');
      if (!client) {
        // Other local sites, configured CORS origins and ordinary navigations cannot read the settings.
        const local = 'http://' + host;
        const own = origin === local && Number(new URL(local).port || 80) === req.socket.localPort;
        if (!own && !(dev && /^http:\/\/(localhost|127\.0\.0\.1):5187$/.test(origin ?? ''))) throw new Refuse(403, 'Use the local studio page.');
      }
      if (req.method !== 'POST') { res.setHeader('allow', 'POST'); throw new Refuse(405, 'Use POST.'); }
      const setup = path === '/api/mcp/setup';
      if (!setup && req.headers.authorization !== 'Bearer ' + (client ? mcp.setup.token : mcp.setup.ticket)) {
        res.setHeader('www-authenticate', 'Bearer'); throw new Refuse(401, 'Use the token on the MCP page.');
      }
      if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw new Refuse(415, 'Send JSON.');
      const data = (await body(req, client ? LIMIT : path === '/api/mcp/reply' ? 512000 : 256)).toString('utf8');
      if (client && req.headers.authorization !== 'Bearer ' + mcp.setup.token) throw new Refuse(401, 'Reconnect from the MCP page.');
      if (path.startsWith('/api/v1/') || path === '/api/mcp/access') return mcpApi(req, res, mcp, data);
      if (setup) return json(res, mcp.setup);
      if (path === '/api/mcp/events') return mcp.connect(res);
      if (path === '/api/mcp/reply') {
        let value: unknown; try { value = JSON.parse(data); } catch { throw new Refuse(400, 'Send JSON.'); }
        if (!mcp.reply(value)) throw new Refuse(400, 'No matching request.');
        return json(res, { ok: true });
      }
      if (!client) throw new Refuse(404, 'Unknown bridge call.');
      const accept = req.headers.accept ?? '*/*';
      if (!accept.includes('application/json') && !accept.includes('*/*')) throw new Refuse(406, 'Accept JSON replies.');
      const control = new AbortController(); res.once('close', () => control.abort());
      const answer = await rpc(data, mcp.call, control.signal, req.headers);
      if (control.signal.aborted) return;
      if (!answer.body) { res.writeHead(answer.status); res.end(); return; }
      return json(res, answer.body, answer.status);
    }
    if (path === '/api/health') return json(res, { ok: true, name: 'openhiggsfield' }); if (path === '/api/voices' && req.method === 'GET') return json(res, { voices: await speech.voices() });
    if (path === '/api/speak' && req.method === 'POST') { let ask: { text?: unknown; voice?: unknown }; try { ask = JSON.parse((await body(req, 100_000)).toString('utf8')); } catch (e) { if (e instanceof Refuse) throw e; throw new Refuse(400, 'The request was not readable.'); } const text = typeof ask?.text === 'string' ? ask.text.trim() : ''; const voice = typeof ask?.voice === 'string' ? ask.voice : ''; if (!text) throw new Refuse(400, 'Write some text first.'); if (text.length > 5000) throw new Refuse(400, 'Use at most 5000 characters at a time.'); if (voice && !(await speech.voices()).some((v) => v.id === voice)) throw new Refuse(400, 'This computer does not have that voice.'); const sound = await speech.speak(text, voice); res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': sound.length, 'cache-control': 'no-store' }); res.end(sound); return; }
    if (path.startsWith('/api/replicate/')) return replicate(req, res, url); if (path.startsWith('/api/comfyui/')) return comfyui(req, res, url); if (path.startsWith('/api/')) throw new Refuse(404, 'The helper does not know that call.');
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Refuse(405, 'Not allowed.'); return file(res, path, req.method === 'HEAD');
  })().catch((e: unknown) => { if (res.headersSent) { res.destroy(); return; } const known = e instanceof Refuse || e instanceof ModuleError; if (!known) console.error(e instanceof Error ? e.message : e); json(res, { error: known ? e.message : 'The helper could not do that.' }, known ? e.status : e instanceof URIError ? 400 : 500); }); });
  server.once('close', jobs.close);
  return server;
}
