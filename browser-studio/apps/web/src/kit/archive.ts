import { zipSync } from 'fflate';

// PNG entries already use DEFLATE. OpenRaster expects an uncompressed mimetype first.
export async function archive(files: [string, Blob][], type = 'application/zip') {
  const entries: Record<string, Uint8Array> = Object.create(null);
  for (const [name, file] of files) entries[name] = new Uint8Array(await file.arrayBuffer());
  const bytes = zipSync(entries, { level: 0 });
  return new Blob([bytes.buffer as ArrayBuffer], { type });
}
