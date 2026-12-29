"use client";

import { RUNTIME } from "@/components/audio-tools/voice/model-runtime.js";
import { paletteFile, spriteModel, vocabFile, words } from "@/lib/pixel-art";

export const pixelSpecs = [spriteModel.files.wasm, paletteFile, vocabFile, RUNTIME.lib, RUNTIME.wasm].map(spec => ({
  ...spec, name: spec.url.split("/").pop()!,
}));
export const remainingBytes = (files: File[]) => pixelSpecs.filter(s => !files.some(f => f.name === s.name && f.size === s.size)).reduce((sum, next) => sum + next.size, 0);
export function checkPixelFiles(files: File[]) {
  if (new Set(files.map(f => f.name)).size !== files.length || files.some(f => !pixelSpecs.some(s => s.name === f.name && s.size === f.size))) {
    throw new Error("Choose the original files shown under Advanced. Check their names and sizes.");
  }
}

export function checkSprite(caption: string, seed: number) {
  if (caption.length > 200 || words(caption).length < 1 || words(caption).length > 12) throw new Error("Use 1 to 12 English words for one object.");
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new Error("Use a whole seed from 0 to 4294967295.");
}

export type PixelProgress = { label: string; fraction: number };

/** Use the same verified WebAssembly inference worker as Pixel Studio. No worker
 * is constructed until the person has authorized every missing byte. */
export async function drawSprite(opts: {
  caption: string;
  seed: number;
  files: File[];
  approvedBytes: number;
  signal: AbortSignal;
  progress: (progress: PixelProgress) => void;
}): Promise<File> {
  const { caption, seed, files, signal, progress } = opts;
  signal.throwIfAborted();
  checkSprite(caption, seed);
  checkPixelFiles(files);
  if (remainingBytes(files) !== opts.approvedBytes) throw new Error("Review the download size and try again.");
  const worker = new Worker(new URL("./pixel.worker.ts", import.meta.url), { type: "module" });
  try {
    const rgba = await new Promise<Uint8ClampedArray<ArrayBuffer>>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      worker.onerror = () => reject(new Error("Drawing stopped. Use a browser with WebAssembly and try again."));
      worker.onmessage = ({ data }) => {
        if (data.error) reject(new Error(data.error));
        else if (data.rgba) resolve(data.rgba);
        else progress(data);
      };
      worker.postMessage({ caption, seed, files });
    });
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("The browser couldn't prepare a picture.");
    ctx.putImageData(new ImageData(rgba, 16, 16), 0, 0);
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
    signal.throwIfAborted();
    if (!png) throw new Error("Could not save these pixels. Try again.");
    return new File([png], "sprite-" + seed + ".png", { type: "image/png" });
  } finally {
    worker.terminate();
  }
}
