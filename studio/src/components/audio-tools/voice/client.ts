// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
interface Speech {
  agreed: boolean;
  text: string;
  voice: string;
  speed: number;
  localFiles?: File[];
  signal?: AbortSignal;
  onStatus?: (note: string) => void;
}
interface Reply {
  status?: string;
  blob?: Blob;
  error?: string;
}

let worker: Worker | undefined;
let sessionFiles: File[] | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let queue = Promise.resolve();
const release = () => {
  worker?.terminate();
  worker = undefined;
  sessionFiles = undefined;
};
const stopped = () => new DOMException("Stopped.", "AbortError");

/** Keep one warm session. Stopping a running job also stops any download or WASM call. */
export function speak({ agreed, text, voice, speed, localFiles, signal, onStatus }: Speech): Promise<Blob> {
  if (!agreed) return Promise.reject(new Error("Allow downloads for browser speech first."));
  if (typeof Worker === "undefined" || !globalThis.crypto?.subtle || typeof WebAssembly === "undefined")
    return Promise.reject(new Error("Browser speech needs a recent browser on HTTPS or localhost."));
  if (signal?.aborted) return Promise.reject(stopped());
  onStatus?.("Waiting for the voice");
  return new Promise((resolve, reject) => {
    const cancel = () => reject(stopped());
    signal?.addEventListener("abort", cancel, { once: true });
    queue = queue.then(
      () =>
        new Promise<void>((next) => {
          signal?.removeEventListener("abort", cancel);
          if (signal?.aborted) return next();
          clearTimeout(idle);
          const finish = (error?: Error, blob?: Blob) => {
            signal?.removeEventListener("abort", abort);
            if (error) {
              release();
              reject(error);
            } else {
              idle = setTimeout(release, 60000);
              resolve(blob!);
            }
            next();
          };
          const abort = () => finish(stopped());
          const failed = () => finish(new Error("The speech tool could not start. Reload the page and try again."));
          signal?.addEventListener("abort", abort, { once: true });
          try {
            // The worker keeps the model and dictionary in memory between lines and jobs.
            if (sessionFiles !== localFiles) release();
            sessionFiles = localFiles;
            worker ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
            worker.onerror = worker.onmessageerror = failed;
            worker.onmessage = ({ data }: MessageEvent<Reply>) => {
              if (data.status) onStatus?.(data.status);
              else if (data.blob) finish(undefined, data.blob);
              else finish(new Error(data.error || "The voice made no sound."));
            };
            worker.postMessage({ text, voice, speed, localFiles });
          } catch {
            failed();
          }
        }),
    );
  });
}
