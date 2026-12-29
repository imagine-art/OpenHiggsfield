import { hostKind } from "@/lib/page-place";
import { interactiveRefusal } from "@/server/gpu/gate";
import { gpuTargetFor, targetUrl } from "@/server/gpu/target";
import { starterProgress } from "@/server/gpu/starter-install";

const headers = { "Cache-Control": "private, no-store" };
function local(address: string) {
  try {
    const url = new URL(address);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && hostKind(url.hostname) === "loopback";
  } catch {
    return false;
  }
}

function refused(request: Request) {
  const error = interactiveRefusal(request);
  if (error) return Response.json({ error }, { status: 403, headers });
  const target = gpuTargetFor(request, "fix");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (target.kind !== "install" || !local(targetUrl(target)) || !local("http://" + host) || !local(request.url) || request.headers.has("authorization")) {
    return Response.json({ error: "Open this studio on the computer running your local model." }, { status: 403, headers });
  }
}

export async function GET(request: Request) {
  const no = refused(request);
  if (no) return no;
  const pack = new URL(request.url).searchParams.get("pack");
  if (pack !== null && pack !== "video") return Response.json({ error: "Unknown setup choice" }, { status: 400, headers });
  return Response.json(await (pack ? starterProgress("status", undefined, "video") : starterProgress("status")), { headers });
}

// The only extra choice is the fixed video pack. No caller-controlled address, command, or filesystem path.
export async function POST(request: Request) {
  const no = refused(request);
  if (no) return no;
  const action = request.headers.get("x-studio-action");
  if (!request.headers.get("origin") || (action !== "install" && action !== "stop")) {
    return Response.json({ error: "Use the model setup controls on Home." }, { status: 400, headers });
  }
  const run = request.headers.get("x-studio-run") ?? undefined;
  const pack = new URL(request.url).searchParams.get("pack");
  if (pack !== null && pack !== "video") return Response.json({ error: "Unknown setup choice" }, { status: 400, headers });
  return Response.json(await (pack ? starterProgress(action, run, "video") : starterProgress(action, run)), { headers });
}
