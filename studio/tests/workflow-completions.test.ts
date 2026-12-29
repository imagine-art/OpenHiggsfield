import Database from "better-sqlite3";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkCompletions } from "../scripts/comfy/check-completions.mjs";
import { tempDir } from "./helpers/temp-dir";

const workflow = "flux1-dev-t2i";
const output = { assetId: "asset", url: "/api/files/generated/result.png", kind: "image" };

function fixture(sql = "") {
  const dir = tempDir("studio-results-");
  mkdirSync(join(dir, "files", "generated"), { recursive: true });
  const file = join(dir, "files", "generated", "result.png");
  writeFileSync(file, "1234");
  const db = new Database(join(dir, "fuobe.db"));
  try {
    db.exec(`
      CREATE TABLE generations(id, provider, status, external_id, completed_at, request_json, external_meta_json, outputs_json);
      CREATE TABLE assets(id, generation_id, source, account_id, held, kind, rel_path, size);
      INSERT INTO generations VALUES ('job', 'comfyui', 'succeeded', 'run', 1,
        '{"prompt":"private"}', '{"workflowId":"${workflow}"}', '${JSON.stringify([output])}');
      INSERT INTO assets VALUES ('asset', 'job', 'generation', NULL, 0, 'image', 'generated/result.png', 4);
      ${sql}
    `);
  } finally {
    db.close();
  }
  return { dir, file };
}

describe("saved ComfyUI results", () => {
  it("requires the current template bytes for a current result and retains historical counts", () => {
    const hash = createHash("sha256").update(readFileSync("workflows/comfyui/flux1-dev-t2i.json")).digest("hex");
    for (const template of [hash, "0".repeat(64), undefined]) {
      const { dir } = fixture(template ? `UPDATE generations SET external_meta_json = json_set(external_meta_json, '$.templateSha256', '${template}')` : "");
      expect(checkCompletions(dir).get(workflow)).toBe(1);
      expect(checkCompletions(dir, { currentOnly: true }).has(workflow)).toBe(template === hash);
      const check = spawnSync(process.execPath, ["scripts/comfy/check-completions.mjs", "--current", "--require", workflow],
        { env: { NODE_ENV: "test", FUOBE_DATA_DIR: dir }, encoding: "utf8" });
      expect(check.status).toBe(template === hash ? 0 : 1);
      expect(check.stdout).not.toContain(hash);
    }
  });

  it("reports a complete job without printing request contents or file paths", () => {
    const { dir, file } = fixture();
    const run = () => spawnSync(process.execPath, ["scripts/comfy/check-completions.mjs", "--require", workflow],
      { env: { NODE_ENV: "test", FUOBE_DATA_DIR: dir }, encoding: "utf8" });
    const result = run();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(workflow + " 1");
    expect(result.stdout + result.stderr).not.toMatch(/private|result\.png/);
    unlinkSync(file);
    expect(run().status).toBe(1);
  });

  it.each([
    "UPDATE generations SET provider = 'mock'",
    "UPDATE generations SET status = 'failed'",
    "UPDATE generations SET external_id = NULL",
    "UPDATE generations SET request_json = '{\"account\":\"tenant\"}'",
    "UPDATE generations SET external_meta_json = 'invalid'",
    "UPDATE generations SET external_meta_json = '{\"workflowId\":\"unknown\"}'",
    "UPDATE generations SET outputs_json = 'invalid'",
    "UPDATE generations SET outputs_json = '[]'",
    "UPDATE generations SET outputs_json = json_insert(outputs_json, '$[#]', json('{}'))",
    "UPDATE assets SET held = 1",
    "UPDATE assets SET account_id = 'tenant'",
    "UPDATE assets SET source = 'upload'",
    "UPDATE assets SET generation_id = 'other'",
    "UPDATE assets SET size = 6",
    "UPDATE assets SET kind = 'video'",
    "UPDATE assets SET rel_path = '../other.png'; UPDATE generations SET outputs_json = json_set(outputs_json, '$[0].url', '/api/files/../other.png')",
  ])("excludes %s", sql => {
    const { dir } = fixture(sql);
    writeFileSync(join(dir, "other.png"), "1234");
    expect(checkCompletions(dir).size).toBe(0);
  });

  it.skipIf(process.platform === "win32")("ignores a link to a file outside the library", () => {
    const { dir, file } = fixture();
    unlinkSync(file);
    writeFileSync(join(dir, "other.png"), "1234");
    symlinkSync(join(dir, "other.png"), file);
    expect(checkCompletions(dir).size).toBe(0);
  });

  it("does not create a database when the studio has never run", () => {
    const dir = tempDir("studio-empty-");
    expect(() => checkCompletions(dir)).toThrow();
    expect(existsSync(join(dir, "fuobe.db"))).toBe(false);
  });
});
