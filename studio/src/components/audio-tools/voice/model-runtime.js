// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
// Includes Massless by Chuck Crawley (MIT). See public/vendor/openhiggsfield/massless.txt.
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/";

/** ONNX Runtime Web 1.30.0 (MIT, Microsoft): used here with WebAssembly only. */
export const RUNTIME = {
  name: "ONNX Runtime Web 1.30.0",
  license: "MIT",
  lib: { url: `${ORT}ort.webgpu.bundle.min.mjs`, sha256: "0730816731ce2cdfb06f273da065d4a1c7091eb9d1756a83b2916c8a89d015e2", size: 117732 },
  wasm: { url: `${ORT}ort-wasm-simd-threaded.asyncify.wasm`, sha256: "39f9f0894d478800487ed9f7dbe92618498db320cf55c8e3d89adff8dce658da", size: 26781914 },
};

export const CACHE_NAME = "openhiggsfield-models-v1";
export const mb = (bytes) => `${bytes >= 1e7 ? Math.round(bytes / 1e6) : (bytes / 1e6).toFixed(1)} MB`;
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

async function sha256(buf) {
  return hex(await crypto.subtle.digest("SHA-256", buf));
}

/** An explicitly selected file must pass the same checks as a download. Never cache a second copy. */
export async function fetchVerified(file, label, progress, localFiles = [], signal) {
  signal?.throwIfAborted();
  const local = localFiles.find((candidate) => candidate.name === file.url.split("/").pop());
  if (local) {
    progress(0, `Checking ${label}`);
    if (local.size === file.size) {
      const buf = await local.arrayBuffer();
      if (buf.byteLength === file.size && (await sha256(buf)) === file.sha256) return buf;
    }
    throw new Error(`Could not verify ${local.name}. Select the original file and try again.`);
  }
  const url = new URL(file.url, self.location.origin).href;
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
  } catch {
    /* no Cache API (private mode): download every time */
  }
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        progress(0, `Checking ${label}`);
        const buf = await hit.arrayBuffer();
        if (buf.byteLength === file.size && (await sha256(buf)) === file.sha256) return buf;
        await cache.delete(url);
      }
    } catch {
      /* fall through to a fresh download */
    }
  }
  progress(0, `Downloading ${label}`);
  let res;
  try {
    res = await fetch(url, { credentials: "omit", ...(signal && { signal }) });
  } catch {
    throw new Error("Could not get this tool ready. Check your connection and try again.");
  }
  if (!res.ok || !res.body) throw new Error("Could not get this tool ready. Try again in a moment.");
  const buf = new Uint8Array(file.size);
  const reader = res.body.getReader();
  let got = 0;
  let last = 0;
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new Error("Could not get this tool ready. Check your connection and try again.");
    });
    if (done) break;
    if (got + value.length > file.size) {
      await reader.cancel();
      throw new Error("Could not verify the download. Try again.");
    }
    buf.set(value, got);
    got += value.length;
    if (got - last > 1 << 20 || got === file.size) {
      last = got;
      progress(got / file.size, `Downloading ${label}`);
    }
  }
  if (got !== file.size || (await sha256(buf.buffer)) !== file.sha256) {
    throw new Error("Could not verify the download. Try again.");
  }
  if (cache) {
    try {
      await cache.put(url, new Response(buf, { headers: { "content-type": "application/octet-stream" } }));
    } catch {
      /* storage full: it still runs now, it just downloads again next time */
    }
  }
  return buf.buffer;
}

let ortPromise = null;
export function loadRuntime(progress, localFiles) {
  ortPromise ||= (async () => {
    const lib = await fetchVerified(RUNTIME.lib, "the AI runtime", progress, localFiles);
    const wasm = await fetchVerified(RUNTIME.wasm, "the AI runtime", progress, localFiles);
    const url = URL.createObjectURL(new Blob([lib], { type: "text/javascript" }));
    let ort;
    try {
      ort = await import(/* webpackIgnore: true */ url);
    } finally {
      URL.revokeObjectURL(url);
    }
    ort.env.wasm.wasmBinary = wasm; // the checked bytes; the runtime never fetches its own
    ort.env.wasm.numThreads = 1; // threads need cross-origin isolation, which this site does not set
    ort.env.wasm.proxy = false;
    ort.env.logLevel = "error";
    return ort;
  })();
  ortPromise.catch(() => (ortPromise = null));
  return ortPromise;
}

let entry;
export async function withModel(model, run, progress, localFiles) {
  if (!entry) {
    const ort = await loadRuntime(progress, localFiles);
    const file = model.files.wasm;
    const bytes = await fetchVerified(file, `${model.name} (${mb(file.size)})`, progress, localFiles);
    progress(1, "Getting ready…");
    const session = await ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    entry = { session, backend: "wasm", ort };
  }
  return run(entry);
}
