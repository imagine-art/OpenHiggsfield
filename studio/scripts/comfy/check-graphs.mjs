// Read-only inspection. No queue operations, placeholder weights or graph changes.
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { LIBRARY, loadInputs } from "./build-requirements.mjs";

export function checkGraph(entry, graph, subset, packClasses = new Set()) {
  const errors = [];
  const visited = new Set();
  const active = new Set();
  function walk(id) {
    if (active.has(id)) {
      errors.push("Cycle at " + id);
      return;
    }
    if (visited.has(id)) return;
    if (!Object.hasOwn(graph, id)) {
      errors.push("Unknown node " + id);
      return;
    }
    active.add(id);
    visited.add(id);
    const node = graph[id];
    if (!subset[node.class_type] && !packClasses.has(node.class_type)) errors.push("Unknown class " + node.class_type);
    for (const [name, link] of Object.entries(node.inputs)) {
      if (!Array.isArray(link)) continue;
      const [from, port] = link;
      if (link.length !== 2 || typeof from !== "string" || !Number.isInteger(port) || port < 0) {
        errors.push("Invalid connection " + id + "." + name);
        continue;
      }
      walk(from);
      const sockets = subset[graph[from]?.class_type]?.output;
      if (sockets && port >= sockets.length) errors.push("Unknown output " + from + "." + port);
    }
    active.delete(id);
  }
  if (!entry.outputs.length) errors.push("No declared outputs");
  for (const output of entry.outputs) walk(output.node);
  for (const [name, bindings] of Object.entries(entry.bindings)) {
    for (const { node, input } of bindings) {
      if (!visited.has(node)) errors.push("Unreachable binding " + name + " on " + node);
      else {
        // applyBindings converts frame offsets into seconds for the FFmpeg loader.
        const target = graph[node];
        const slot = target.class_type === "VHS_LoadVideoFFmpeg" && input === "skip_first_frames" ? "start_time" : input;
        if (!Object.hasOwn(target.inputs, slot)) errors.push("Missing binding " + node + "." + slot);
      }
    }
  }
  for (const id of Object.keys(graph)) if (!visited.has(id)) errors.push("Unused node " + id);
  return errors;
}

export function compareInstallation(graph, required, files, inventory) {
  const missingNodes = [...new Set(Object.values(graph).map(n => n.class_type))].filter(t => !Object.hasOwn(inventory, t));
  const missingFiles = [], unknownFiles = [];
  for (const key of required) {
    const file = files[key];
    const menus = (file.loaders ?? []).flatMap(([type, name]) => {
      const input = inventory[type]?.input;
      const field = input?.required?.[name] ?? input?.optional?.[name];
      const options = field?.[0] === "COMBO" ? field[1]?.options : field?.[0];
      return Array.isArray(options) ? [options] : [];
    });
    if (!menus.length) unknownFiles.push(key);
    else if (!menus.flat().some(value => String(value).replaceAll("\\", "/") === file.file)) missingFiles.push(key);
  }
  return { missingNodes, missingFiles, unknownFiles };
}

async function main() {
  const { manifest, graphs, subset } = loadInputs();
  const { files, workflows } = JSON.parse(readFileSync(join(LIBRARY, "requirements.json"), "utf8"));
  let inventory;
  if (process.argv.includes("--local")) {
    const response = await fetch("http://127.0.0.1:8188/object_info", {
      redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Could not read local node definitions");
    inventory = await response.json();
  }
  const totals = {};
  const missingSchemas = new Set();
  for (const w of manifest.workflows) {
    const graph = graphs[w.id];
    const packClasses = new Set(Object.values(workflows[w.id].packs).flat());
    for (const { class_type } of Object.values(graph)) if (!subset[class_type]) missingSchemas.add(class_type);
    const errors = checkGraph(w, graph, subset, packClasses);
    if (errors.length) {
      console.error(w.id, errors.join(", "));
      process.exitCode = 1;
    }
    if (inventory) {
      const diff = compareInstallation(graph, workflows[w.id].files, files, inventory);
      const state = diff.missingNodes.length ? "missingNodes" : diff.missingFiles.length ? "missingDefaultWeights"
        : diff.unknownFiles.length ? "unknownWeights" : "noVisibleGaps";
      totals[state] = (totals[state] ?? 0) + 1;
      if (process.argv.includes("--all")) console.log(w.id, state, JSON.stringify(diff));
    }
  }
  console.log("Inspected", manifest.workflows.length, "graphs.", inventory ? totals : "");
  console.log(missingSchemas.size, "node types lack a stored schema. Their port counts remain unchecked.");
  console.log("Checks cover graph structure and optionally local node and default file menus. No renders submitted.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
