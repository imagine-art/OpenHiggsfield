// A complete browser pass writes the index last. Replays require the corresponding local
// screenshots at the original viewport size and the exact PNG bytes from that pass.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

export const widths = [[390, 844], [1440, 900]];

export async function evidence(folder, check) {
  const path = folder + "/review.json";
  const facts = {};
  const prints = {};
  const digest = async (name, width, height) => {
    const bytes = await readFile(folder + "/" + name + ".png");
    assert.ok(bytes.length > 2000 && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a", name);
    assert.equal(bytes.readUInt32BE(16), width, name);
    assert.equal(bytes.readUInt32BE(20), height, name);
    return createHash("sha256").update(bytes).digest("hex");
  };
  const verify = async ({ screens, captures }) => {
    for (const [width, height] of widths) {
      const items = check(screens[width], width, height);
      assert.ok(items.length > 0);
      for (const name of items) assert.equal(await digest(name, width, height), captures[name], name);
    }
    console.log(folder, "both viewports passed");
  };
  if (process.argv.length === 2) {
    await verify(JSON.parse(await readFile(path, "utf8")));
    process.exit(0);
  }
  return {
    async record(width, item) {
      const height = widths.find(([w]) => w === width)[1];
      for (const name of check(item, width, height)) prints[name] = await digest(name, width, height);
      facts[width] = item;
    },
    async save() {
      const index = { screens: facts, captures: prints };
      await verify(index);
      await writeFile(path, JSON.stringify(index, null, 2) + "\n");
    },
  };
}
