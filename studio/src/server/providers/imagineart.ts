import "server-only";
import { isIP } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { IMAGINEART_SPECS } from "@/lib/catalog/imagineart.generated";
import { buildPayload } from "@/lib/catalog/payload";
import { accountKeyError, cloudKey, missingKeyError, redactKey, standIn } from "../provider-keys";
import { blockedForAccounts, discardBody, fetchPublic, isPrivateAddress, MAX_REMOTE_BYTES } from "../remote-fetch";
import type { KeyCheck } from "./fal";
import { ProviderError, type ProviderAdapter, type RemoteOutput } from "./types";

const api = () => `${standIn("imagineart") ?? "https://api.imagine.art"}/v1`;
const key = () => cloudKey("imagineart");
const blocked = (ip: string) => isPrivateAddress(ip) || blockedForAccounts(ip);
const localOnly = (ip: string) => ip !== "127.0.0.1" && ip !== "::1";
const invalid = () => new ProviderError("ImagineArt sent an invalid response.");

// No redirects, including for the signed PUT and result GET. fetchPublic checks
// the actual socket address, even on installs that allow private input URLs.
function mediaUrl(value: unknown): string {
  const u = typeof value === "string" && /^https?:\/\/[^/\\\s]/.test(value) && !/[\s\\]/.test(value) ? URL.parse(value) : null;
  if (!u || u.username || u.password || u.hash) throw invalid();
  if (u.origin === standIn("imagineart")) return u.href;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (u.protocol !== "https:" || /^localhost\.?$/i.test(host) || (isIP(host) && blocked(host))) throw invalid();
  return u.href;
}

function media(url: string, init: RequestInit, maxBytes: number) {
  return fetchPublic(url, init, { maxBytes, blocked: new URL(url).origin === standIn("imagineart") ? localOnly : blocked });
}

function id(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_-]+$/.test(value)) throw invalid();
  return value;
}

type Data = Record<string, unknown>;
const object = (v: unknown): v is Data => !!v && typeof v === "object" && !Array.isArray(v);
const words = (v: unknown, k: string) => typeof v === "string" ? redactKey(v, k).trim().slice(0, 300) : "";

async function request(path: string, k: string, body?: object, deadlineMs = 20_000): Promise<unknown> {
  if (!k) throw missingKeyError("imagineart");
  const res = await fetchPublic(`${api()}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${k}`, ...(body && { "Content-Type": "application/json" }) },
    ...(body && { body: JSON.stringify(body) }),
  }, { blocked: standIn("imagineart") ? localOnly : blocked, deadlineMs });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const status = res.status;
    const detail = object(json) ? words(json.message, k) : "";
    const message = status === 401 ? "ImagineArt rejected the key. Check it in Settings."
      : status === 402 ? "Check your ImagineArt balance and spending limit."
      : status === 403 ? "Check the permissions and restrictions on your ImagineArt key."
      : status === 429 ? "ImagineArt is busy. Wait before trying again."
      : `ImagineArt returned ${status}. ${detail}`.trim();
    const retry = Number(res.headers.get("retry-after"));
    throw Object.assign(new ProviderError(message, status), { retryAfterS: Number.isSafeInteger(retry) && retry > 0 ? retry : undefined });
  }
  if (!object(json) || json.status === "error" || json.data == null) throw invalid();
  return json.data;
}

// /models also lists public models anonymously. Confirm the key on an authenticated read.
export async function testImagineArtKey(k: string): Promise<KeyCheck> {
  try {
    if (!Array.isArray(await request("models", k))) throw invalid();
    if (!Array.isArray(await request("assets/files?limit=1", k))) throw invalid();
    return { ok: true, detail: "ImagineArt accepted the key." };
  } catch (e) {
    if (!(e instanceof ProviderError)) return { ok: false, reason: "unreachable", detail: "Could not reach ImagineArt." };
    const { status } = e;
    return { ok: false, status, detail: e.message, reason: status === 401 ? "rejected" : status === 402 ? "balance" : "odd" };
  }
}

async function data(path: string, k: string, body?: object, deadlineMs?: number): Promise<Data> {
  try {
    const value = await request(path, k, body, deadlineMs);
    if (!object(value)) throw invalid();
    return value;
  } catch (e) {
    if (e instanceof ProviderError && (e.status === 401 || e.status === 402)) throw accountKeyError("imagineart", e.status, e.message, k) ?? e;
    throw e;
  }
}

const transient = (e: unknown) => !(e instanceof ProviderError) || e.status === 429 || (e.status ?? 0) >= 500;

export const imagineartProvider: ProviderAdapter = {
  id: "imagineart",
  label: "ImagineArt",
  isConfigured: () => !!key(),
  test: () => testImagineArtKey(key()),

  async prepareFile(bytes, type) {
    if (!/^(image|audio|video)\//.test(type) || !bytes.length || bytes.length > 100_000_000) throw new ProviderError("Choose an image, video or audio file up to 100 MB.");
    const k = key();
    const upload = await data("assets/files/uploads", k, { content_type: type, content_length: bytes.length });
    const file = id(upload.id);
    const put = await media(mediaUrl(upload.upload_url), { method: "PUT", body: new Uint8Array(bytes), headers: { "Content-Type": type } }, 1024 * 1024);
    discardBody(put);
    if (!put.ok) throw new ProviderError(`ImagineArt upload failed (${put.status}).`);
    const until = Date.now() + 120_000;
    let delay = 2000;
    while (Date.now() + delay < until) {
      await wait(delay);
      delay = 2000;
      try {
        const now = await data(`assets/files/${file}/status`, k, undefined, Math.max(1, Math.min(20_000, until - Date.now())));
        if (now.status === "finished") return `https://asset.imagine.art/processed/${file}`;
        if (now.status === "error") throw new ProviderError("ImagineArt could not process the file.");
        if (now.status !== "pending" && now.status !== "processing") throw invalid();
      } catch (e) {
        if (!transient(e)) throw e;
        delay = Math.max(delay, ((e as { retryAfterS?: number }).retryAfterS ?? 0) * 1000);
      }
    }
    throw new ProviderError("ImagineArt took too long to prepare the file.");
  },

  async submit({ route, model, input }) {
    const kind = model.kind;
    if (route.provider !== "imagineart" || !route.map || (kind !== "image" && kind !== "video")) throw invalid();
    if (input.loras?.length) throw new ProviderError("ImagineArt does not support LoRAs in this studio.");
    const spec = IMAGINEART_SPECS.find((s) => s.id === route.endpoint);
    if (!spec || spec.type !== kind) throw invalid();
    const fields = buildPayload(route.map, input);
    // Check the final values after uploads and any prompt enhancement, before a billable POST.
    if (Object.keys(fields).some((k) => !Object.hasOwn(spec.fields, k))) throw invalid();
    for (const [name, field] of Object.entries(spec.fields)) {
      const value = fields[name];
      if (value === undefined && !field.required) continue;
      const bad = () => new ProviderError(`Check the ${name.replaceAll("_", " ")} for ${spec.name}.`, 400);
      if (value === undefined) throw bad();
      if (field.kind === "bool" && typeof value !== "boolean") throw bad();
      if (field.kind === "int" && (typeof value !== "number" || !Number.isInteger(value) || value < field.min! || value > field.max!)) throw bad();
      if (field.kind === "url_list" && (!Array.isArray(value) || value.length < field.min_items! || value.length > field.max_items!)) throw bad();
      for (const v of Array.isArray(value) ? value : [value]) {
        if (field.kind === "url" || field.kind === "url_list") {
          if (typeof v !== "string" || v.length > field.max_length!) throw bad();
          mediaUrl(v);
        }
        if (field.kind === "string" && (typeof v !== "string" || v.trim().length < field.min_length! || v.length > field.max_length!)) throw bad();
        if (field.values && !field.values.includes(v)) throw bad();
        if (field.kind === "draft") id(v);
      }
    }
    const payload = { model: route.endpoint, input: fields };
    const draft = IMAGINEART_SPECS.some((s) => {
      const from = s.fields.draft_id?.from;
      return from?.models.includes(route.endpoint) && fields.resolution === from.input.resolution;
    });
    const accepted = await data(`${kind}/generate`, key(), payload);
    return { externalId: id(accepted.id), meta: { kind, draft, pollNext: Date.now() + (kind === "image" ? 3000 : 5000) }, payload };
  },

  async poll({ externalId, meta, model }) {
    const k = key();
    try {
      const job = await data(`generations/${id(externalId)}/status`, k);
      switch (job.status) {
        case "pending":
        case "queued": return { state: "queued" };
        case "processing": return { state: "running" };
        case "failed": return { state: "failed", error: words(object(job.error) ? job.error.message : job.message, k) || "ImagineArt could not finish this run." };
        case "completed": {
          const outputs: RemoteOutput[] = [];
          for (const kind of ["video", "image", "audio"] as const) {
            const files = job[`${kind}s`] ?? [];
            if (!Array.isArray(files)) throw invalid();
            for (const file of files) {
              const url = mediaUrl(object(file) ? file.url : file);
              const draftId = kind === "video" && meta.draft
                ? id((object(file) ? file.draft_id : undefined) ?? job.draft_id ?? externalId)
                : undefined;
              outputs.push({ url, kind, draftId, download: (limit) => media(url, {}, Math.min(limit ?? MAX_REMOTE_BYTES, MAX_REMOTE_BYTES)) });
            }
          }
          if (!outputs.length) throw new ProviderError("ImagineArt returned no files.");
          const expected = meta.kind ?? model.kind;
          if (!outputs.some(file => file.kind === expected)) throw new ProviderError(`ImagineArt returned no ${expected} files. Check the job in your ImagineArt history.`);
          return { state: "succeeded", outputs };
        }
        default: throw invalid();
      }
    } catch (e) {
      if (transient(e)) throw e;
      return { state: "failed", error: (e as Error).message };
    }
  },
};
