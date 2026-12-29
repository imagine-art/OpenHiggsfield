import type { Scale } from "@/lib/upscale-lanczos";
import type { ResizeUpdate } from "./resize.worker";
import { readLocalPhoto } from "./local-source";

export async function resizeImage(source: string, scale: Scale, signal: AbortSignal, progress: (percent: number) => void) {
  const blob = await readLocalPhoto(source, signal);
  signal.throwIfAborted();
  const worker = new Worker(new URL("./resize.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<Blob>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      worker.onerror = () => reject(new Error("Image processing stopped. Use a recent browser and try again."));
      worker.onmessage = ({ data }: MessageEvent<ResizeUpdate>) => {
        if ("error" in data) reject(new Error(data.error));
        else if ("result" in data) resolve(data.result);
        else if (!signal.aborted) progress(data.percent);
      };
      worker.postMessage({ blob, scale });
    });
  } finally {
    worker.terminate();
  }
}
