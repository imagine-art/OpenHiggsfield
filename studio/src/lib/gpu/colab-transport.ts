import { sniffMedia } from "../sniff";

const PROXY = /^https:\/\/[a-z0-9][a-z0-9-]{0,50}-8787-colab\.googleusercontent\.com$/;
const LOCAL = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9]\d{0,4})?$/;
const ENDED = "Colab disconnected. Check your units and run step 4 again, or use step 3 alone.";

interface Code {
  origin: string;
  session: string;
  secret: string;
  expires: number;
}

export type ColabKind = "upscale" | "image" | "video" | "edit" | "audio";
export type ColabProject = "canvas" | "cinema";
export const colabMime = (kind: ColabKind) => kind === "video" ? "video/mp4" : kind === "audio" ? "audio/mpeg" : "image/png";
export const colabName = (type: string) => type === "video/mp4" ? "Colab.mp4" : type === "audio/mpeg" ? "Colab.mp3" : "Colab.png";

interface Info {
  kind: ColabKind;
  name: string;
  gpu: string;
  project?: ColabProject;
}

interface Reply {
  id: number;
  status: number;
  bytes?: ArrayBuffer;
  sha256?: string;
  info?: Info;
}

export function parseColabCode(raw: string, now = Date.now()): Code {
  try {
    if (raw.length > 1024) throw new Error();
    const code = JSON.parse(atob(raw.trim().replaceAll("-", "+").replaceAll("_", "/")));
    if (
      typeof code.origin === "string" && PROXY.test(code.origin) &&
      typeof code.session === "string" && /^[a-f0-9]{32}$/.test(code.session) &&
      typeof code.secret === "string" && /^[\w-]{43}$/.test(code.secret) &&
      Number.isSafeInteger(code.expires) && code.expires * 1000 > now && code.expires * 1000 <= now + 120_000
    ) return code;
  } catch {}
  throw new Error("Invalid or expired code. Copy a new one from step 4.");
}

// The notebook frame opens this tab. Google credentials stay in that frame's storage partition.
function channelTo(peer: Window, origin: string, signal: AbortSignal): Promise<MessagePort> {
  return new Promise((resolve, reject) => {
    const challenge = crypto.randomUUID();
    const clean = () => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      signal.removeEventListener("abort", fail);
    };
    const fail = () => {
      clean();
      reject(new Error("Open the studio from step 4 in Colab. If your browser blocks it, use step 3 alone."));
    };
    const receive = (event: MessageEvent) => {
      if (event.source !== peer || event.origin !== origin || event.data?.ready !== challenge) return;
      clean();
      const channel = new MessageChannel();
      peer.postMessage({ connect: challenge }, origin, [channel.port2]);
      resolve(channel.port1);
    };
    const timer = setTimeout(fail, 10_000);
    window.addEventListener("message", receive);
    signal.addEventListener("abort", fail);
    peer.postMessage({ hello: challenge }, origin);
  });
}

export async function checkColabOwner() {
  if (!LOCAL.test(location.origin)) throw new Error("Use your local studio.");
  const response = await fetch("/api/auth/me", { cache: "no-store", redirect: "error" });
  const viewer = response.ok && (await response.json());
  if (viewer?.owner !== true || viewer.publicSignup !== false) throw new Error("Use a private studio as its owner.");
}

async function encodePicture(file?: File) {
  if (!file) return "";
  if (file.size > 8 * 2 ** 20) throw new Error("Choose a picture under 8 MB.");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Could not read that picture."));
    reader.readAsDataURL(file);
  });
}

/** One tab, one job at a time. No worker registration, server queue or provider selection. */
export async function pairColab(raw: string, signal: AbortSignal, ended: () => void) {
  const { origin, secret, session } = parseColabCode(raw);
  const peer = window.opener as Window | null;
  if (!peer || peer.closed) throw new Error("Use Open local studio in step 4, then paste your code in that tab.");
  await checkColabOwner();
  signal.throwIfAborted();
  const port = await channelTo(peer, origin, signal);
  let id = 0;
  let closed = false;
  let last = Date.now();
  const until = last + 30 * 60_000;
  let pending: ((reply: Reply) => void) | undefined;

  function stop() {
    if (closed) return;
    closed = true;
    clearInterval(watch);
    signal.removeEventListener("abort", stop);
    window.removeEventListener("pagehide", stop);
    port.postMessage({ id: ++id, path: "/stop", body: {} });
    port.close();
    pending?.({ id, status: 0 });
    ended();
  }
  const watch = setInterval(() => {
    if (peer!.closed || Date.now() >= until || Date.now() - last > 300_000) stop();
  }, 1000);
  window.addEventListener("pagehide", stop);
  signal.addEventListener("abort", stop);
  port.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data?.id === id) pending?.(data);
  };

  async function call(path: "/pair" | "/run" | "/status", body: object = {}) {
    if (closed || signal.aborted) throw new Error(ENDED);
    const answer = await new Promise<Reply>((resolve) => {
      const timeout = setTimeout(stop, 60_000);
      pending = (reply) => {
        clearTimeout(timeout);
        pending = undefined;
        resolve(reply);
      };
      port.postMessage({ id: ++id, path, body });
    });
    last = Date.now();
    if (answer.status === 400 && path === "/run") throw new Error("Check your prompt and picture. Use a still image up to 2 megapixels.");
    if (![200, 202].includes(answer.status)) {
      stop();
      if (answer.status === 502) throw new Error("Run failed. Check the runtime log and GPU memory in Colab.");
      throw new Error(ENDED);
    }
    return answer;
  }

  const { info } = await call("/pair", { session, secret });
  if (!info || !["image", "upscale", "video", "edit", "audio"].includes(info.kind) || typeof info.gpu !== "string" || typeof info.name !== "string" ||
      (info.project !== undefined && !(info.project === "canvas" && info.kind === "image") && !(info.project === "cinema" && info.kind === "video"))) {
    stop();
    throw new Error(ENDED);
  }
  let running = false;
  const type = colabMime(info.kind);
  async function run(prompt: string, picture?: File) {
    if (closed || signal.aborted) throw new Error(ENDED);
    if (running) throw new Error("A Colab job is already running. Wait for it to finish or disconnect.");
    running = true;
    try {
      return await submit(prompt, picture);
    } finally {
      running = false;
    }
  }
  async function submit(prompt: string, picture?: File) {
    await checkColabOwner();
    await call("/run", { prompt, picture: await encodePicture(picture) });
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const { status, bytes, sha256 } = await call("/status");
      if (status === 202) continue;
      if (!bytes || bytes.byteLength > 64 * 2 ** 20 || sniffMedia(new Uint8Array(bytes, 0, Math.min(64, bytes.byteLength)))?.contentType !== type) {
        stop();
        throw new Error("Colab returned an invalid or incomplete file.");
      }
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      if (closed || signal.aborted) throw new Error(ENDED);
      if (Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("") !== sha256) {
        stop();
        throw new Error("The transfer was incomplete. Check the output folder in Colab.");
      }
      return new File([bytes], colabName(type), { type });
    }
  }
  return { info, run, stop };
}
