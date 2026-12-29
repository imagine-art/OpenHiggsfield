// Main-thread side of the image tools: talks to the model worker and reports what a first use downloads.

import { RUNTIME, MODELS, modelFile, CACHE_NAME, mb } from './image-models.js';

// Adapted for OpenHiggsfield from ChuckGPTX/massless (MIT). Dispatch one
// job at a time so stopping the active worker never loses other transfers.
let worker = null;
let seq = 0;
let active = null;
const queue = [];

function finish(job, error, result) {
  job.signal?.removeEventListener('abort', job.abort);
  if (job === active) active = null;
  if (error) job.reject(error);
  else job.resolve(result);
  dispatch();
}

function dispatch() {
  if (active || !queue.length) return;
  const job = active = queue.shift();
  try {
    worker ??= new Worker(new URL('./image-ai-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (job !== active || data.id !== job.id) return;
      if (data.type === 'progress') job.onProgress?.(data.fraction, data.label);
      else finish(job, data.type === 'done' ? null : new Error(data.message), data.result);
    };
    worker.onerror = e => {
      if (job !== active) return;
      worker.terminate();
      worker = null;
      finish(job, new Error(e.message || 'The image tools stopped unexpectedly. Try again.'));
    };
    worker.postMessage({ id: job.id, type: job.type, payload: job.payload }, job.transfer);
  } catch (error) {
    finish(job, error);
  }
}

/** Buffers transfer only when the job starts. A queued cancellation leaves the active job untouched. */
export function runJob(type, payload, { transfer = [], onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const job = { id: ++seq, type, payload, transfer, resolve, reject, onProgress, signal };
    job.abort = () => {
      if (job === active) {
        worker.terminate();
        worker = null;
      } else {
        const index = queue.indexOf(job);
        if (index < 0) return;
        queue.splice(index, 1);
      }
      finish(job, new DOMException('Stopped.', 'AbortError'));
    };
    signal?.addEventListener('abort', job.abort, { once: true });
    queue.push(job);
    dispatch();
  });
}

let gpu = null;
export function hasWebGPU() {
  gpu ||= (async () => {
    try {
      return !!(navigator.gpu && (await navigator.gpu.requestAdapter()));
    } catch {
      return false;
    }
  })();
  return gpu;
}

async function cachedURLs() {
  try {
    const c = await caches.open(CACHE_NAME);
    return new Set((await c.keys()).map((r) => r.url));
  } catch {
    return new Set();
  }
}

/**
 * What the first use of a model downloads on this device: { bytes, text }. bytes is 0 when it is all cached.
 */
export async function downloadNote(id) {
  const m = MODELS[id];
  const backend = m.files.webgpu && (await hasWebGPU()) ? 'webgpu' : 'wasm';
  const have = await cachedURLs();
  const abs = (u) => new URL(u, location.origin).href;
  const need = [modelFile(id, backend), RUNTIME.lib, RUNTIME.wasm].filter((f) => !have.has(abs(f.url)));
  const bytes = need.reduce((a, f) => a + f.size, 0);
  const model = modelFile(id, backend);
  if (!bytes) return { bytes, text: `${m.name} is saved on this device. Runs here; nothing is uploaded.` };
  const runtime = need.includes(RUNTIME.wasm);
  return {
    bytes,
    text: `Runs on this device; nothing is uploaded. First use downloads ${m.name} (${mb(model.size)}${m.files.webgpu && m.files.webgpu.size !== m.files.wasm.size ? backend === 'webgpu' ? ', WebGPU' : ', no WebGPU here' : ''})${runtime ? ` and the AI runtime (${mb(RUNTIME.lib.size + RUNTIME.wasm.size)})` : ''} once, then keeps ${need.length > 1 ? 'them' : 'it'} in this browser.`,
  };
}

/** Delete every downloaded model and the runtime from this browser. */
export async function clearModels() {
  try {
    return await caches.delete(CACHE_NAME);
  } catch {
    return false;
  }
}
