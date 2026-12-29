// Starts the local API server and the web app together. Ctrl+C stops both.
import { spawn } from "node:child_process";

const run = (args) => spawn(process.execPath, args, { stdio: "inherit" });
const children = [
  run(["--experimental-strip-types", "--no-warnings", "server/main.ts"]),
  run(["node_modules/vite/bin/vite.js"]),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
