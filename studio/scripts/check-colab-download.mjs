/** Compare a step 3 result and the saved studio copy locally, without uploading or modifying either. */
import { createHash } from "node:crypto";
import { createReadStream, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

async function checkCopy(path, expected, source) {
  const file = statSync(path);
  if (!file.isFile() || !file.size || file.size > 64 * 2 ** 20)
    throw new Error(`Choose the original ${source} file, up to 64 MiB.`);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest("hex") !== expected)
    throw new Error(`The ${source} file differs from step 3. Download it again before deleting the runtime.`);
  return file;
}

export async function checkColabDownload(digest, original, saved) {
  if (!/^[a-f0-9]{64}$/i.test(digest ?? "") || !original || !saved)
    throw new Error("Provide the step 3 SHA-256, original download path and saved studio copy path.");
  const local = await checkCopy(original, digest.toLowerCase(), "notebook");
  const studio = await checkCopy(saved, digest.toLowerCase(), "studio");
  if (local.dev === studio.dev && local.ino === studio.ino)
    throw new Error("Download the saved copy from the studio and provide both files separately.");
  return local.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const bytes = await checkColabDownload(process.argv[2], process.argv[3], process.argv[4]);
    console.log(`Both downloads match step 3 (${bytes} bytes). Check the picture or play the result in the studio.`);
  } catch (error) {
    console.error(error.code ? "Could not open both local downloads. Check the paths." : error.message);
    process.exitCode = 1;
  }
}
