// Inspect only the local node catalog, file menus and (optionally) the owner's saved files.
// No credentials, /prompt, install, queue, test media or substitution of unverified weights.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { fileChoices, pickFiles } from "../../src/lib/gpu/model-variants.ts";
import { LIBRARY, loadInputs } from "./build-requirements.mjs";
import { checkGraph, compareInstallation } from "./check-graphs.mjs";
import { checkCompletions } from "./check-completions.mjs";

const reportFolder = "coverage/workflows";
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const key = (name) => name.replaceAll("\\", "/");
const digest = (file) => createHash("sha256").update(readFileSync(join(LIBRARY, file))).digest("hex");

async function local(path, limit) {
  const response = await fetch("http://127.0.0.1:8188" + path, {
    redirect: "error", credentials: "omit", signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return null;
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > limit) throw new Error("The local inventory exceeds the response limit.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function inventory(files) {
  const nodes = await local("/object_info", 64 * 1024 * 1024);
  if (!nodes || typeof nodes !== "object" || Array.isArray(nodes) || !Object.keys(nodes).length) throw new Error("Start ComfyUI on this computer and check its node list.");
  const folders = new Map();
  for (const folder of new Set(Object.values(files).filter((f) => f.presence === "list").map((f) => f.folder))) {
    if (!/^[A-Za-z0-9_.-]+$/.test(folder)) continue;
    for (const path of ["/experiment/models/", "/models/"]) {
      try {
        const rows = await local(path + encodeURIComponent(folder), 8 * 1024 * 1024);
        if (!Array.isArray(rows) || rows.some((r) => typeof r !== "string" && typeof r?.name !== "string")) continue;
        folders.set(folder, new Map(rows.map((r) => typeof r === "string" ? [key(r), undefined] : [key(r.name), r.size])));
        break;
      } catch {
        // An unreadable menu must remain unknown, never interpreted as an empty folder.
      }
    }
  }
  return { nodes, folders };
}

export function inspectFiles(id, graph, index, { nodes, folders }) {
  const choices = fileChoices(index, id);
  const inputs = new Set(choices.flatMap((choice) => choice.files));
  const result = compareInstallation(graph, inputs, index.files, nodes);
  const absent = new Set(result.missingFiles), uncertain = new Set(result.unknownFiles);
  const mismatch = new Set();
  for (const id of inputs) {
    const file = index.files[id];
    if (file.presence !== "list") continue;
    const folder = folders.get(file.folder);
    if (!folder) continue;
    const name = key(file.file);
    uncertain.delete(id);
    if (!folder.has(name)) absent.add(id);
    else {
      absent.delete(id);
      const size = folder.get(name);
      if (Number.isSafeInteger(size) && file.sizeBytes > 0 && size !== file.sizeBytes) mismatch.add(id);
    }
  }
  const available = (k) => !absent.has(k) && !mismatch.has(k) && !uncertain.has(k);
  const selected = pickFiles(choices, { variants: true, has: available }) ?? choices[0];
  const choose = (set) => selected.files.filter((k) => set.has(k));
  return {
    variant: selected.variant,
    missingNodes: result.missingNodes,
    missingFiles: choose(absent),
    wrongSize: choose(mismatch),
    unknownFiles: choose(uncertain),
  };
}

export function support(row) {
  if (row.graphErrors.length) return "Invalid graph";
  if (row.missingNodes.length) return "Missing nodes";
  if (row.wrongSize.length) return "File size mismatch";
  if (row.missingFiles.length) return "Missing files";
  if (row.unknownFiles.length || row.unknownPorts.length) return "Manual check";
  if (row.firstRun.length) return "First run download";
  return "No visible gaps";
}

export async function inspect(history) {
  const { manifest, graphs, subset } = loadInputs();
  const index = read(join(LIBRARY, "requirements.json"));
  const records = read(new URL("./validation-state.json", import.meta.url));
  const here = await inventory(index.files);
  const completed = history ? checkCompletions(history, { currentOnly: true }) : null;
  const results = [];
  for (const w of manifest.workflows) {
    const graph = graphs[w.id], requirements = index.workflows[w.id];
    const current = digest(w.file), record = records[w.id];
    const accepted = !record ? "No record" : record.sha256 !== current ? "Graph changed" : record.validated === true ? "Accepted" : "Rejected";
    const schemas = { ...subset };
    const classes = new Set(Object.values(graph).map((n) => n.class_type));
    for (const name of classes) {
      const def = here.nodes[name];
      if (Array.isArray(def?.output)) schemas[name] = def;
    }
    const gaps = inspectFiles(w.id, graph, index, here);
    const packs = Object.entries(requirements.packs).filter(([, names]) => names.some((n) => gaps.missingNodes.includes(n))).map(([pack]) => pack);
    const row = {
      id: w.id, title: w.title, sha256: current, accepted, completed: completed ? completed.get(w.id) ?? 0 : null,
      graphErrors: checkGraph(w, graph, schemas, new Set(Object.values(requirements.packs).flat())),
      unknownPorts: [...classes].filter((name) => !Array.isArray(schemas[name]?.output)),
      packs, ...gaps, firstRun: requirements.firstRun ?? [],
    };
    results.push({ ...row, state: support(row) });
  }
  return results;
}

const escape = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const list = (name, values) => values.length ? `<h3>${escape(name)}</h3><ul>${values.map((v) => "<li>" + escape(v) + "</li>").join("")}</ul>` : "";
export function report(results) {
  const states = [...new Set(results.map((r) => r.state))].sort();
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Local workflows · OpenHiggsfield</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;background:#111113;color:#f4f4f5;max-width:1040px;padding:24px;font:15px/1.55 system-ui,sans-serif}h1{font-size:clamp(26px,5vw,42px);line-height:1.2;margin:18px 0 8px}p{color:#b3b5bd;margin:8px 0}header{position:sticky;top:0;background:#111113;padding:14px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap}input,select{min-width:0;border:1px solid #404044;border-radius:12px;color:inherit;font:inherit;padding:11px;background:#202023}input{flex:1 1 220px}select{max-width:100%}details{margin:10px 0;background:#1b1b1e;padding:14px 18px;border-radius:16px;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:600}summary span{display:block;font-size:13px;font-weight:400;margin-top:6px;color:#48e4c2}h3{font-size:14px;margin:17px 0 4px}ul{margin:0;padding-left:20px}code{color:#bcbfc8}output{min-width:5ch}
</style><body><p>OpenHiggsfield · Local inspection</p><h1>Workflows on this computer</h1>
<p>File lists and node checks describe this installation. Queue records refer to the exact template. Only saved results with matching files count as completed.</p>
<header><input type="search" aria-label="Search workflows" placeholder="Find a tool, file or node"><select aria-label="Setup status"><option value="">All statuses</option>${states.map((s) => "<option>" + escape(s) + "</option>").join("")}</select><output aria-live="polite"></output></header>
${results.map((r) => `<details data-state="${escape(r.state)}"><summary>${escape(r.title)}<span>${escape(r.state)} · ${escape(r.variant || "standard files")} · ${r.completed === null ? "History unchecked" : r.completed + " completed"}</span></summary>
<p><code>${escape(r.id)}</code> · Queue decision · ${escape(r.accepted)}</p>
${list("Graph errors", r.graphErrors)}${list("Missing add-ons", r.packs)}${list("Missing nodes", r.missingNodes)}
${list("Ports to check", r.unknownPorts)}${list("Missing model files", r.missingFiles)}${list("Files with an unexpected size", r.wrongSize)}${list("Files to check manually", r.unknownFiles)}${list("Extra downloads on first use", r.firstRun)}
<p>In Settings, open the local GPU check. Review the tool’s model and add-on plan before installing. Recheck after restarting ComfyUI.</p></details>`).join("")}
<script>
const input=document.querySelector("input"),select=document.querySelector("select"),rows=[...document.querySelectorAll("details")];
function filter(){let n=0;for(const r of rows){r.hidden=!!(select.value&&r.dataset.state!==select.value)||!r.textContent.toLowerCase().includes(input.value.trim().toLowerCase());if(!r.hidden)n++}document.querySelector("output").textContent=n+" / "+rows.length}
input.oninput=select.onchange=filter;filter();
</script></body></html>`;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((s) => s !== "--history")) throw new Error("Usage: node scripts/comfy/inspect-workflows.mjs [--history]");
  const rows = await inspect(args.includes("--history") ? resolve(process.env.FUOBE_DATA_DIR ?? "data") : null);
  mkdirSync(reportFolder, { recursive: true });
  writeFileSync(join(reportFolder, "summary.json"), JSON.stringify(rows, null, 2) + "\n");
  writeFileSync(join(reportFolder, "index.html"), report(rows));
  console.log("Local workflow report", rows.length, "templates", join(reportFolder, "index.html"));
  for (const [name, list] of Object.entries(Object.groupBy(rows, (row) => row.state))) console.log(name, list.length);
  if (rows.some((r) => r.graphErrors.length)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
