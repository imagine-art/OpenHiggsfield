import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { checkColabDownload } from "../scripts/check-colab-download.mjs";
import { tempDir } from "./helpers/temp-dir";

it("checks both downloads against step 3 and requires an independent studio copy", async () => {
  const dir = tempDir("fuobe-colab-receipt-");
  const original = join(dir, "original.png"), saved = join(dir, "saved.png");
  const bytes = Buffer.from("transfer fixture");
  const hash = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(original, bytes);
  writeFileSync(saved, bytes);
  expect(await checkColabDownload(hash, original, saved)).toBe(bytes.length);
  await expect(checkColabDownload(hash, original, original)).rejects.toThrow(/separately/);
  await expect(checkColabDownload("missing", original, saved)).rejects.toThrow(/SHA-256/);
  writeFileSync(saved, Buffer.alloc(bytes.length));
  await expect(checkColabDownload(hash, original, saved)).rejects.toThrow(/studio file differs/);
  writeFileSync(original, bytes.subarray(0, -1));
  await expect(checkColabDownload(hash, original, saved)).rejects.toThrow(/notebook file differs/);
});
