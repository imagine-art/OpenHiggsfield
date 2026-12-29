import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, constants } from "node:fs";
import { link, lstat, mkdir, open, readdir, realpath, statfs, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { loadIndex } from "./index-file";
import { activeInstall, installSize, type InstallProgress } from "@/lib/ai-setup/starter-install";

// All paths and digests are from the ungated Apache-2.0 Z-Image Turbo pack.
// Do not infer paths from the HTTP client or from an untrusted ComfyUI response.
export const revision = "6fc90a3b1b653e935a0d175e260736de25b84df5";
export const starterFiles = [
  { folder: "vae", name: "ae.safetensors", size: 335304388, sha: "afc8e28272cd15db3919bacdb6918ce9c1ed22e96cb12c4d5ed0fba823529e38" },
  { folder: "text_encoders", name: "qwen_3_4b_fp8_mixed.safetensors", size: 5631994051, sha: "72450b19758172c5a7273cf7de729d1c17e7f434a104a00167624cba94f68f15" },
  { folder: "diffusion_models", name: "z_image_turbo_int8_convrot.safetensors", size: 6201001296, sha: "be517ebd47c912a5626a588e1aeea43e6be4a43c0cdcd2b48a2a780d9f358635" },
];
export const total = starterFiles.reduce((n, f) => n + f.size, 0);
const base = `https://huggingface.co/Comfy-Org/Z-Image-Turbo/resolve/${revision}/split_files/`;
class Problem extends Error {}

type InstallFile = typeof starterFiles[number] & { url?: string };
export type StarterPack = "image" | "video";

/** Only three server-selected files. No request-supplied URLs, path fragments or graph IDs. */
export function videoFiles(): InstallFile[] {
  const index = loadIndex();
  const selected = [
    ["vae", "wan_2.1_vae.safetensors"],
    ["text_encoders", "umt5-xxl-encoder-Q3_K_S.gguf"],
    ["diffusion_models", "Wan2.1-VACE-1.3B-Q4_K_S.gguf"],
  ] as const;
  return selected.map(([folder, name]) => {
    const file = index.files[`${folder}/${name}`];
    // The compact inventory omits safetensors digests. This is the shared Wan 2.1 VAE pin.
    const sha = folder === "vae" ? "2fc39d31359a4b0a64f55876d8ff7fa8d780956ae2cb13463b0223e15148976b" : file?.sha256;
    if (!file || file.gated || !file.sizeBytes || !sha || !/^https:\/\/huggingface\.co\/[^/]+\/[^/]+\/resolve\/[a-f0-9]{40}\//.test(file.pinnedUrl)) {
      throw new Problem("The video setup information is incomplete. Update the studio and try again.");
    }
    return { folder, name, size: file.sizeBytes, sha, url: file.pinnedUrl };
  });
}
const fileStat = (p: string) => lstat(p).catch((e: NodeJS.ErrnoException) => {
  if (e.code === "ENOENT") return undefined;
  throw e;
});

export async function modelDirectory(configured = process.env.FUOBE_COMFYUI_DIR, home = homedir()) {
  const candidates = configured ? [configured] : ["ComfyUI", "Documents/ComfyUI", "ComfyUI_windows_portable/ComfyUI"].map((p) => join(/* turbopackIgnore: true */ home, p));
  const found = [];
  for (const root of candidates) {
    if (!isAbsolute(root) || !(await fileStat(root))?.isDirectory()) continue;
    const models = join(root, "models");
    if (!(await fileStat(models))?.isDirectory()) continue;
    if (!configured && !(await fileStat(join(root, "main.py")))?.isFile() && !(await fileStat(join(root, "user")))?.isDirectory()) continue;
    found.push(await realpath(models));
  }
  return found.length === 1 ? found[0] : undefined;
}

async function inspect(root: string, file: InstallFile) {
  const directory = join(root, file.folder);
  const installed = join(directory, file.name);
  const temp = join(directory, "." + file.name + ".openhiggsfield-part");
  const dir = await fileStat(directory);
  if (dir && !dir.isDirectory()) throw new Problem("This model folder uses a shortcut. Use manual setup to choose the correct location.");
  const existing = await fileStat(installed);
  if (existing && (!existing.isFile() || existing.size !== file.size)) throw new Problem("A different file already uses this model’s name. Move it aside in Advanced setup, then check again.");
  const part = await fileStat(temp);
  if (part && (!part.isFile() || part.nlink !== 1 || part.size > file.size)) throw new Problem("A temporary file needs attention. Check the model folder in Advanced setup.");
  if (!existing && dir && (await readdir(directory)).some((name) => name.startsWith("." + file.name + ".") && name.endsWith("-download"))) {
    throw new Problem("Another app is downloading this model. Let it finish, then check again.");
  }
  return { directory, installed, temp, part, existing: !!existing, offset: existing ? file.size : part?.size ?? 0 };
}

function describe(e: unknown) {
  if (e instanceof Problem) return e.message;
  if ((e as NodeJS.ErrnoException)?.code === "ENOSPC") return "This computer ran out of space. Make room, then resume.";
  return "Couldn’t finish the download. Check your connection and folder access, then resume.";
}

export async function transfer(root: string, file: InstallFile, signal: AbortSignal, update: (bytes: number, checking: boolean) => void, get = fetch) {
  const { directory, installed, temp, part, existing, offset } = await inspect(root, file);
  if (!existing) await mkdir(directory, { recursive: true });
  if (await realpath(directory) !== directory) throw new Problem("The model folder changed. Check its location and try again.");
  signal.throwIfAborted();
  let received = offset;
  const hash = createHash("sha256");
  if (offset) {
    let checked = 0;
    for await (const chunk of createReadStream(existing ? installed : temp, { signal })) {
      hash.update(chunk);
      checked += chunk.length;
      update(checked, true);
    }
    if (checked !== offset) throw new Problem("A model file changed during the check. Try again.");
  }
  if (!existing && offset < file.size) {
    // A pause or connection failure before the first byte leaves an empty partial file.
    // Reopen that file but request the full response when there are no bytes to resume.
    const flags = part ? constants.O_APPEND : constants.O_CREAT | constants.O_EXCL;
    const handle = await open(/* turbopackIgnore: true */ temp, flags | constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0), 0o600);
    try {
      const opened = await handle.stat();
      if (!opened.isFile() || opened.nlink !== 1 || opened.size !== offset ||
          (part && (opened.dev !== part.dev || opened.ino !== part.ino))) {
        throw new Problem("The temporary model file changed. Check the model folder and try again.");
      }
      signal.throwIfAborted();
      const headers: Record<string, string> = offset ? { Range: `bytes=${offset}-` } : {};
      const res = await get(file.url ?? base + file.folder + "/" + file.name, { headers, signal, credentials: "omit", cache: "no-store" });
      if (!res.body || (res.url && !res.url.startsWith("https:")) || (offset ? res.status !== 206 || res.headers.get("content-range") !== `bytes ${offset}-${file.size - 1}/${file.size}` : res.status !== 200)) {
        await res.body?.cancel();
        throw new Problem("Download interrupted. Check your connection and resume when the model host is available.");
      }
      const reader = res.body.getReader();
      try {
        for (;;) {
          signal.throwIfAborted();
          const { done, value } = await reader.read();
          if (done) break;
          if (received + value.length > file.size) throw new Problem("The download size changed. Check for a studio update.");
          let written = 0;
          while (written < value.length) {
            const { bytesWritten } = await handle.write(value, written, value.length - written);
            if (!bytesWritten) throw new Problem("Can’t save this model. Check your disk space.");
            written += bytesWritten;
          }
          hash.update(value);
          received += value.length;
          update(received, false);
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      await handle.sync();
    } finally {
      await handle.close();
    }
  }
  signal.throwIfAborted();
  if (received !== file.size) throw new Problem("The transfer stopped early. Resume to finish the remaining download.");
  if (hash.digest("hex") !== file.sha) {
    if (!existing) await unlink(temp);
    throw new Problem(existing ? "An installed model failed verification. Keep a backup and move it aside before retrying." : "The new file failed verification and was removed. Try the download again.");
  }
  if (!existing) {
    // Exclusive publication. A different process may have completed this file in the meantime.
    await link(temp, installed);
    await unlink(temp);
  }
}

type Job = { pack: StarterPack; files: InstallFile[]; root: string; progress: InstallProgress; controller: AbortController };
const shared = globalThis as typeof globalThis & { studioModelInstall?: Job };

async function install({ root, files, progress, controller }: Job) {
  try {
    let before = 0;
    for (const [i, file] of files.entries()) {
      await transfer(root, file, controller.signal, (size, checking) => {
        progress.state = checking ? "checking" : "downloading";
        progress.message = `${checking ? "Verifying" : "Downloading"} file ${i + 1} of ${files.length}`;
        progress.downloaded = before + size;
        progress.remaining = progress.total - before - size;
      });
      before += file.size;
    }
    progress.state = "finished";
    progress.message = "All model files verified.";
  } catch (e) {
    progress.state = controller.signal.aborted ? "stopped" : "failed";
    progress.message = controller.signal.aborted ? "Download paused. Resume when you’re ready." : describe(e);
  }
}

export async function starterProgress(action: "status" | "install" | "stop", run?: string, pack: StarterPack = "image"): Promise<InstallProgress> {
  const previous = shared.studioModelInstall;
  let files: InstallFile[];
  try {
    files = pack === "video" ? videoFiles() : starterFiles;
  } catch {
    return { state: "external", total: 0, downloaded: 0, remaining: 0, message: "Update the studio to restore its model list, then check again." };
  }
  const total = files.reduce((sum, f) => sum + f.size, 0);
  const busy = { state: "external", total, downloaded: 0, remaining: total, message: "Another model is downloading. Pause it or wait until it finishes, then check again." } as const;
  const info: InstallProgress = { state: "external", total, downloaded: 0, remaining: total, message: "Choose your local model folder in Advanced setup or use the browser model." };
  try {
    const root = await modelDirectory();
    if (!root) return info;
    if (previous?.root === root && previous.pack === pack) {
      if (action === "stop" && run === previous.progress.run && activeInstall(previous.progress.state)) previous.controller.abort();
      if (action !== "install" || activeInstall(previous.progress.state)) return previous.progress;
    }
    if (previous && activeInstall(previous.progress.state)) return busy;
    const paths = await Promise.all(files.map((file) => inspect(root, file)));
    const have = paths.reduce((sum, file) => sum + file.offset, 0);
    const disk = await statfs(root);
    const remaining = total - have;
    if (remaining && disk.bavail * disk.bsize < remaining + 1e9) throw new Problem(`Free up space for ${installSize(remaining)} plus 1 GB for the studio, then check again.`);
    if (action !== "install") return { state: "available", message: "Ready to install", total, downloaded: have, remaining };
    // Recheck after all awaits so two tabs cannot both create a job.
    const active = shared.studioModelInstall;
    if (active && activeInstall(active.progress.state)) return active.pack === pack && active.root === root ? active.progress : busy;
    const progress: InstallProgress = { state: "checking", message: "Checking the model folder", total, downloaded: 0, remaining, run: randomUUID() };
    const job = { root, pack, files, progress, controller: new AbortController() };
    shared.studioModelInstall = job;
    void install(job);
    return progress;
  } catch (e) {
    return { ...info, message: describe(e) };
  }
}
