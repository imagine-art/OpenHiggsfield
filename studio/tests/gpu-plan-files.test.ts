import { expect, it } from "vitest";
import { loadIndex } from "@/server/gpu/index-file";
import { withPlanChecksums } from "@/server/gpu/plan-files";

const index = loadIndex();
const key = index.workflows["sdxl-t2i"].files[0];
const sdxl = index.files[key];
const expected = "31e35c80fc4829d14f90153f4c74cd59c90b779f6afe05a74cd6120b893f7e5b";

it("supplies checksums to the guide without changing the shared requirements", () => {
  const original = structuredClone(index);
  const guide = withPlanChecksums(index);
  expect(guide.files[key].sha256).toBe(expected);
  for (const [name, f] of Object.entries(guide.files)) expect(f.sha256, name).toMatch(/^[a-f0-9]{64}$/);
  expect(withPlanChecksums(index)).toBe(guide);
  expect(index).toEqual(original);
});

it("does not attach the digest of a different checkpoint, revision or byte count", () => {
  for (const change of [
    { sizeBytes: sdxl.sizeBytes - 1 },
    { url: sdxl.url + ".bak" },
    { pinnedUrl: sdxl.url },
    { pinnedUrl: sdxl.pinnedUrl.replace("sd_xl_base_1.0", "other") },
  ]) {
    const files = { [key]: { ...sdxl, sha256: undefined, ...change } };
    expect(withPlanChecksums({ ...index, files }).files[key].sha256).toBeUndefined();
  }
});
