// Local proxy for the ImagineArt video API. Request shapes follow the Apache-2.0 SDK at
// github.com/imagine-art/imagine-js. The key arrives with each request and is never stored.
import { HttpError, type Request, type ServerModule } from "../../server/app.ts";

const API = "https://api.imagine.art/v1";
const ASSETS = "https://asset.imagine.art/processed/";
export const MODELS = ["kling-4.0", "kling-4.0-frames"];

type Data = Record<string, any>;

export function createGenerate(fetcher: typeof fetch = fetch, pause = 2000): ServerModule {
  async function call(request: Request, method: string, path: string, body?: unknown): Promise<Data> {
    const key = request.headers["x-api-key"];
    if (typeof key !== "string" || !/^[\x21-\x7e]{8,200}$/.test(key)) throw new HttpError(401, "Enter your API key");
    let response: Response;
    try {
      response = await fetcher(API + path, {
        method,
        headers: { authorization: `Bearer ${key}`, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new HttpError(502, "Could not reach the ImagineArt API");
    }
    const json = (await response.json().catch(() => ({}))) as Data;
    if (!response.ok || !json.data) {
      const detail = typeof json.message === "string" ? json.message : `HTTP ${response.status}`;
      throw new HttpError(response.ok ? 502 : response.status, `ImagineArt: ${detail.slice(0, 300)}`);
    }
    return json.data as Data;
  }

  const idFrom = (request: Request) => {
    const id = request.url.searchParams.get("id") ?? "";
    if (!/^[\w-]{1,100}$/.test(id)) throw new HttpError(400, "Missing or bad job id");
    return id;
  };

  return {
    id: "generate",
    routes: [
      {
        method: "POST",
        path: "/api/generate/upload",
        async handler(request) {
          const type = request.headers["content-type"] ?? "";
          if (!["image/png", "image/jpeg", "image/webp"].includes(type)) throw new HttpError(400, "Use a PNG, JPEG or WebP image");
          if (!request.body.length) throw new HttpError(400, "The image is empty");
          const created = await call(request, "POST", "/assets/files/uploads", { content_type: type, content_length: request.body.length });
          // The upload URL is signed, so it must not receive the API key.
          const put = await fetcher(String(created.upload_url), { method: "PUT", headers: { "content-type": type }, body: new Uint8Array(request.body), signal: AbortSignal.timeout(120_000) });
          if (!put.ok) throw new HttpError(502, `Image upload failed: HTTP ${put.status}`);
          const id = encodeURIComponent(String(created.id));
          for (let attempt = 0; attempt < 60; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, pause));
            const status = await call(request, "GET", `/assets/files/${id}/status`).catch((error) => {
              if (error instanceof HttpError && error.status >= 500) return { status: "pending" };
              throw error;
            });
            if (status.status === "error") throw new HttpError(502, "ImagineArt could not process the image");
            if (status.status !== "pending") return { body: { url: ASSETS + id } };
          }
          throw new HttpError(504, "The image was still processing after two minutes");
        },
      },
      {
        method: "POST",
        path: "/api/generate/start",
        async handler(request) {
          let input: Data;
          try {
            input = JSON.parse(request.body.toString("utf8"));
          } catch {
            throw new HttpError(400, "Bad request");
          }
          const { model, prompt, duration, resolution, image_url } = input ?? {};
          if (!MODELS.includes(model)) throw new HttpError(400, "Unsupported model");
          if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2000) throw new HttpError(400, "The prompt must be 1 to 2000 characters");
          if (!Number.isInteger(duration) || duration < 3 || duration > 30) throw new HttpError(400, "Duration must be 3 to 30 seconds");
          if (resolution !== "720p" && resolution !== "1080p") throw new HttpError(400, "Resolution must be 720p or 1080p");
          if (model === "kling-4.0-frames" && !String(image_url).startsWith(ASSETS)) throw new HttpError(400, "This model needs an uploaded start image");
          // Sent once and never retried: a repeat could be charged twice.
          const inputs = { prompt, duration: String(duration), resolution, ...(model === "kling-4.0-frames" ? { image_url } : {}) };
          const job = await call(request, "POST", "/video/generate", { model, input: inputs }).catch((error) => {
            if (error instanceof HttpError && error.status >= 500) throw new HttpError(error.status, `${error.message}. Check your ImagineArt history before trying again.`);
            throw error;
          });
          return { body: { id: job.id } };
        },
      },
      {
        method: "GET",
        path: "/api/generate/status",
        async handler(request) {
          const job = await call(request, "GET", `/generations/${idFrom(request)}/status`);
          return { body: { status: job.status } };
        },
      },
      {
        method: "GET",
        path: "/api/generate/video",
        async handler(request) {
          // The URL comes from the job itself, so this cannot be used to fetch arbitrary addresses.
          const job = await call(request, "GET", `/generations/${idFrom(request)}/status`);
          const url = String(job.videos?.[0]?.url ?? "");
          if (job.status !== "completed" || !url.startsWith("https://")) throw new HttpError(409, "The video is not ready");
          const video = await fetcher(url, { signal: AbortSignal.timeout(300_000) });
          if (!video.ok) throw new HttpError(502, `Video download failed: HTTP ${video.status}`);
          return { type: "video/mp4", body: Buffer.from(await video.arrayBuffer()) };
        },
      },
    ],
  };
}

export default createGenerate();
