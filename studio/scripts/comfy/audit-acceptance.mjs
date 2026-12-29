// Offline evidence only. A successful queue submission cannot prove a render finished.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LIBRARY, loadInputs } from "./build-requirements.mjs";

const { manifest } = loadInputs();
const { workflows } = JSON.parse(readFileSync(join(LIBRARY, "requirements.json"), "utf8"));
const records = JSON.parse(readFileSync(new URL("./validation-state.json", import.meta.url), "utf8"));
const totals = { accepted: 0, stale: 0, rejected: 0, missing: 0 };
for (const { id, file, validated } of manifest.workflows) {
  const record = records[id];
  const hash = createHash("sha256").update(readFileSync(join(LIBRARY, file))).digest("hex");
  const state = !record ? "missing" : hash !== record.sha256 ? "stale" : record.validated === true ? "accepted" : "rejected";
  totals[state]++;
  if (state !== "accepted" || process.argv.includes("--all")) console.log(state, id);
  if ((state === "accepted" || state === "rejected") && record.validated !== validated) {
    console.error("Queue record disagrees with the manifest for", id);
    process.exitCode = 1;
  }
  if (!workflows[id] || Boolean(workflows[id].validated) !== validated) {
    console.error("Outdated requirements index for", id);
    process.exitCode = 1;
  }
}
console.log(manifest.workflows.length, "workflows", totals);
