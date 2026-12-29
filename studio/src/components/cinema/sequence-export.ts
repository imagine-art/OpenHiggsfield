import { Zip, ZipPassThrough, strToU8 } from "fflate";
import { storedPath } from "@/lib/share";
import { chosenTake, type Shot } from "./sequence";

/** Stream original bytes, unchanged. Only the assembled ZIP is held in memory. */
export async function exportSequence(name: string, shots: Shot[], signal: AbortSignal) {
  const chunks: BlobPart[] = [];
  let done = false;
  const zip = new Zip((error, data, final) => {
    if (error) throw error;
    chunks.push(new Blob([data.slice()]));
    done ||= final;
  });
  let remaining = 256 * 1024 * 1024;
  const tooBig = "This scene exceeds the 256 MB download limit. Send it to the Editor or split it into shorter scenes.";
  const files = new Map<string, string>();
  async function include(url: string, path: string) {
    const rel = storedPath(url);
    if (!rel || /[?#]/.test(url)) throw Error("Choose a file from your Library for each shot.");
    const response = await fetch(url, { signal, redirect: "error" });
    if (!response.ok || !response.body) throw Error(`Could not open ${path}. Choose a new file in your Library.`);
    const stream = response.body.getReader();
    const entry = new ZipPassThrough(path);
    zip.add(entry);
    try {
      if (Number(response.headers.get("Content-Length")) > remaining) throw Error(tooBig);
      let bytes = 0;
      while (true) {
        const next = await stream.read();
        if (next.done) break;
        bytes += next.value.length;
        remaining -= next.value.length;
        if (remaining < 0) throw Error(tooBig);
        entry.push(next.value);
      }
      if (!bytes) throw Error(`${path} is empty. Pick another take.`);
      entry.push(new Uint8Array(), true);
      files.set(url, path);
    } finally {
      await stream.cancel().catch(() => undefined);
    }
  }
  const suffix = (url: string) => /\.[a-z0-9]{1,10}$/i.exec(url)?.[0] ?? ".bin";
  try {
    const ordered = [];
    for (const [i, shot] of shots.entries()) {
      const take = chosenTake(shot);
      if (!take) throw Error(`Choose a take for shot ${i + 1}.`);
      const path = `shots/${String(i + 1).padStart(3, "0")}${suffix(take.url)}`;
      await include(take.url, path);
      ordered.push({ path, ...shot });
    }
    for (const s of shots) {
      const urls = [...s.takes.map((t) => t.url), ...s.draft.refs.map((r) => r.ref), ...s.links.flatMap((l) => l.references)];
      if (s.draft.source) urls.push(s.draft.source.url);
      for (const url of urls) if (!files.has(url)) await include(url, `media/${files.size + 1}${suffix(url)}`);
    }
    const manifest = new ZipPassThrough("scene.json");
    zip.add(manifest);
    manifest.push(strToU8(JSON.stringify({ version: 1, name, shots: ordered, files: Object.fromEntries(files) }, null, 2)), true);
    zip.end();
    if (!done) throw Error("The download could not be completed. Try again.");
    return new Blob(chunks, { type: "application/zip" });
  } catch (error) {
    zip.terminate();
    throw error;
  }
}
