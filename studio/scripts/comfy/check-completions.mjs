// Inspect saved results without contacting a server or opening the media.
import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const library = new URL("../../workflows/comfyui/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", library), "utf8"));
const files = new Map(manifest.workflows.map(w => [w.id, w.file]));

// A success flag alone is insufficient. Match every declared result to an
// owner asset from the same job. Keep request contents and text outputs in SQL.
const query = `
  SELECT g.id, json_extract(g.external_meta_json, '$.workflowId') AS workflow,
         json_extract(g.external_meta_json, '$.templateSha256') AS templateSha256,
         a.rel_path, a.size
  FROM generations g
  JOIN json_each(CASE WHEN json_valid(g.outputs_json) THEN g.outputs_json END) o
  LEFT JOIN assets a ON a.generation_id = g.id AND a.source = 'generation'
    AND a.account_id IS NULL AND a.held = 0
    AND a.id = json_extract(o.json, o.fullkey || '.assetId')
    AND a.kind = json_extract(o.json, o.fullkey || '.kind')
    AND '/api/files/' || replace(a.rel_path, char(92), '/') = json_extract(o.json, o.fullkey || '.url')
  WHERE g.provider = 'comfyui' AND g.status = 'succeeded'
    AND length(g.external_id) > 0 AND g.completed_at IS NOT NULL
    AND CASE WHEN json_valid(g.request_json) THEN json_type(g.request_json) = 'object'
      AND json_extract(g.request_json, '$.account') IS NULL END
    AND json_valid(g.external_meta_json)
    AND CASE WHEN json_valid(g.outputs_json) THEN json_type(g.outputs_json) = 'array' END
`;

function present(root, relative, bytes) {
  if (!relative || !Number.isSafeInteger(bytes) || bytes <= 0) return false;
  const parts = relative.split(/[/\\]/);
  if (parts.some(p => !p || p === "." || p === ".." || p.includes(":"))) return false;
  try {
    let file = root;
    let stat = lstatSync(file);
    for (const part of parts) {
      if (!stat.isDirectory()) return false;
      file = join(file, part);
      stat = lstatSync(file);
    }
    return stat.isFile() && stat.size === bytes;
  } catch {
    return false;
  }
}

export function checkCompletions(dataDir, { currentOnly = false } = {}) {
  const db = new Database(join(dataDir, "fuobe.db"), { readonly: true, fileMustExist: true });
  const jobs = new Map();
  const hashes = new Map();
  try {
    db.pragma("query_only = ON");
    for (const row of db.prepare(query).iterate()) {
      if (!files.has(row.workflow)) continue;
      if (currentOnly) {
        if (!row.templateSha256) continue;
        if (!hashes.has(row.workflow)) {
          const bytes = readFileSync(new URL(files.get(row.workflow), library));
          hashes.set(row.workflow, createHash("sha256").update(bytes).digest("hex"));
        }
        if (row.templateSha256 !== hashes.get(row.workflow)) continue;
      }
      const valid = jobs.get(row.id) !== null && present(join(dataDir, "files"), row.rel_path, row.size);
      jobs.set(row.id, valid ? row.workflow : null);
    }
  } finally {
    db.close();
  }
  const counts = new Map();
  for (const workflow of jobs.values()) {
    if (workflow) counts.set(workflow, (counts.get(workflow) ?? 0) + 1);
  }
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const currentOnly = args.includes("--current");
  if (currentOnly) args.splice(args.indexOf("--current"), 1);
  if (args.length && (args.length !== 2 || args[0] !== "--require" || !files.has(args[1]))) {
    console.error("Usage: node scripts/comfy/check-completions.mjs [--current] [--require WORKFLOW_ID]");
    process.exitCode = 2;
  } else {
    try {
      const counts = checkCompletions(resolve(process.env.FUOBE_DATA_DIR ?? "data"), { currentOnly });
      console.log(`${counts.size}/${files.size} ${currentOnly ? "current workflow templates" : "workflow IDs"} have successful ComfyUI jobs with matching files.`);
      for (const [id, count] of [...counts].sort()) console.log(id, count);
      if (args.length && !counts.has(args[1])) process.exitCode = 1;
    } catch {
      console.error("Cannot read studio history or workflow files. Check FUOBE_DATA_DIR and the installed workflow library.");
      process.exitCode = 2;
    }
  }
}
