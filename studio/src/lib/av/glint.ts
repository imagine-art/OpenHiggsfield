// Minimal host for the pinned upstream WebAssembly build. See licenses/glint-MIT.txt.
// https://github.com/CrispStrobe/glint/tree/b4b3f45fcb92955b80d3b0b184822538ca99775f/bindings/wasm
const asset = "/vendor/glint-b4b3f45f.wasm";
export const GLINT_DIGEST = "ede5db038b85a0c2d7bec09654cba8f681ea83256d53490346d0c5df55b21f6c";

type Api = {
  k: WebAssembly.Memory;
  l: () => void; // constructors
  n: (bytes: number) => number; // malloc
  u: (samples: number, frames: number, channels: number, rate: number, format: number, kbps: number,
      vbr: number, quality: number, length: number) => number;
};

async function binary(): Promise<ArrayBuffer> {
  if (typeof process !== "undefined" && process.versions?.node && typeof process.getBuiltinModule === "function") {
    const bytes = await process.getBuiltinModule("fs").promises.readFile("public" + asset);
    return new Uint8Array(bytes).buffer;
  }
  const response = await fetch(asset, { mode: "same-origin", redirect: "error" });
  if (!response.ok) throw new Error("Could not load the sound converter. Reload the studio and try again.");
  return response.arrayBuffer();
}

let modulePromise: Promise<WebAssembly.Module> | undefined;
async function compile() {
  const bytes = await binary();
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (Array.from(digest, n => n.toString(16).padStart(2, "0")).join("") !== GLINT_DIGEST) {
      throw new Error("The sound converter has changed. Check your installation and reload.");
    }
  }
  return WebAssembly.compile(bytes);
}

function failed(): never {
  throw new Error("Could not convert this sound. Try a shorter clip or choose an MP3 file.");
}

// Each call owns a fresh instance. Memory and all pointers are retired together, including on errors.
// The encoder needs only memory growth, with no files, process environment, network, or timers.
async function instance(): Promise<Api> {
  const compiled = await (modulePromise ??= compile().catch(error => {
    modulePromise = undefined;
    throw error;
  }));
  function resize(bytes: number) {
    const delta = Math.ceil((bytes - memory.buffer.byteLength) / 65536);
    if (bytes > 1024 * 1024 * 1024) return 0;
    try {
      if (delta > 0) memory.grow(delta);
      return 1;
    } catch { return 0; }
  }
  const host = { a: failed, b: failed, c: () => 8, d: failed, e: () => 0, f: failed,
    g: () => 0, h: (count: number, size: number) => {
      const words = new Uint32Array(memory.buffer);
      words[count >>> 2] = words[size >>> 2] = 0;
      return 0;
    }, i: failed, j: resize };
  const api = (await WebAssembly.instantiate(compiled, { a: host })).exports as unknown as Api;
  const memory = api.k;
  api.l();
  return api;
}

export async function mp3FromPcm(blocks: Int16Array[], frames: number, channels: number, rate: number, kbps: number) {
  const api = await instance();
  const length = api.n(4);
  const ptr = api.n(frames * channels * 4);
  if (!length || !ptr) failed();
  const pcm = new Float32Array(api.k.buffer, ptr, frames * channels);
  let index = 0;
  for (const block of blocks) {
    for (let i = 0; i < block.length; i++) pcm[index++] = block[i] / 32768;
  }
  blocks.length = 0;
  // Format 0 (MP3), CBR, balanced quality. Growth inside the codec can replace the heap.
  const out = api.u(ptr, frames, channels, rate, 0, kbps, -1, 1, length);
  const size = new DataView(api.k.buffer).getUint32(length, true);
  if (!out || !size || out + size > api.k.buffer.byteLength) failed();
  return new Uint8Array(api.k.buffer, out, size).slice();
}
