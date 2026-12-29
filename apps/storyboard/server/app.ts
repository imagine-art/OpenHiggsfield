import { existsSync, readdirSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export interface Request {
  url: URL;
  headers: IncomingMessage["headers"];
  body: Buffer;
}
export interface Reply {
  status?: number;
  type?: string;
  body: unknown;
}
export interface Route {
  method: "GET" | "POST";
  path: string;
  handler: (request: Request) => Promise<Reply> | Reply;
}
export interface ServerModule {
  id: string;
  routes: Route[];
}

/** An error whose message is safe to show to the person using the app. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MAX_BODY = 25 * 1024 * 1024;
const LOCAL = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Every folder in `dir` with an index.ts that default-exports a ServerModule. */
export async function loadModules(dir: string): Promise<ServerModule[]> {
  if (!existsSync(dir)) return [];
  const found: ServerModule[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name, "index.ts");
    if (entry.isDirectory() && existsSync(file)) found.push((await import(pathToFileURL(file).href)).default);
  }
  return found;
}

// Other web pages must not be able to call this server, including through DNS rebinding.
function isLocalRequest(request: IncomingMessage): boolean {
  try {
    if (!LOCAL.has(new URL(`http://${request.headers.host}`).hostname)) return false;
    const origin = request.headers.origin;
    return !origin || LOCAL.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "Request is larger than 25 MB");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function send(response: ServerResponse, { status = 200, type, body }: Reply) {
  response.writeHead(status, { "content-type": type ?? "application/json", "x-content-type-options": "nosniff" });
  response.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

export function createApi(modules: ServerModule[]): Server {
  const routes = modules.flatMap((module) => module.routes);
  return createServer(async (request, response) => {
    try {
      if (!isLocalRequest(request)) throw new HttpError(403, "Only local requests are allowed");
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      if (url.pathname === "/api/health") return send(response, { body: { ok: true, modules: modules.map((m) => m.id) } });
      const route = routes.find((r) => r.method === request.method && r.path === url.pathname);
      if (!route) throw new HttpError(404, "Not found");
      send(response, await route.handler({ url, headers: request.headers, body: await readBody(request) }));
    } catch (error) {
      const known = error instanceof HttpError;
      if (!known) console.error(error);
      send(response, { status: known ? error.status : 500, body: { error: known ? error.message : "Server error" } });
    }
  });
}
