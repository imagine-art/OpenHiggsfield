// Record only from a history-free installation made by extracting the release.
// The default path verifies the release bytes, built routes and UI captures offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const review = "coverage/main-access/install.json";
const evidence = "coverage/main-access/review.json";
const sha = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const json = path => JSON.parse(readFileSync(path, "utf8"));
const [cmd, dest] = process.argv.slice(2);
const required = ["/", "/image", "/video", "/editor", "/connect", "/library", "/settings", "/canvas"];
if (cmd) {
  assert(cmd === "--record" && dest);
  const audit = json(join(dest, "source-audit.json"));
  const project = join(dest, "OpenHiggsfield");
  const file = (...parts) => join(project, ...parts);
  assert(!existsSync(file(".git")));
  assert(!existsSync(file("browser-studio")));
  const build = file(".next", "BUILD_ID");
  assert(readFileSync(build, "utf8").trim());
  const manifest = json(file(".next", "app-path-routes-manifest.json"));
  const routes = [...new Set(Object.values(manifest))];
  for (const page of required) assert(routes.includes(page), page);
  const assets = ["package.json", "pnpm-lock.yaml", "public/vendor/glint-b4b3f45f.wasm", "src/lib/illustrated.ts"];
  const hashes = Object.fromEntries(assets.map(p => [p, sha(file(p))]));
  const fromPackage = createRequire(file("package.json"));
  const Sqlite = fromPackage("better-sqlite3");
  const db = new Sqlite(":memory:");
  assert.equal(db.prepare("select 42 as answer").get().answer, 42);
  db.close();
  const sharp = fromPackage("sharp");
  const png = await sharp({create:{width:8,height:8,channels:3,background:"#418457"}}).png().toBuffer();
  assert.equal((await sharp(png).metadata()).width,8);
  const report = { audit, hashes, routes:required, built:routes.length, node:process.version,
    sqlite:fromPackage("better-sqlite3/package.json").version, sharp:sharp.versions.sharp,
    screens:sha(evidence) };
  writeFileSync(review, JSON.stringify(report,null,2)+"\n");
}
const saved = json(review);
const {file,sha256,commit} = saved.audit;
const current = execFileSync("git", ["rev-parse", "HEAD"], { encoding:"utf8" }).trim();
assert.equal(commit, current, "The source tree changed. Rebuild and test the current source archive.");
assert.deepEqual(saved.audit, json("coverage/source-audit.json"), "The tested archive differs from the source audit.");
assert.equal(file, basename(file));
assert.equal(file, "OpenHiggsfield-source-"+commit.slice(0,12)+".tar.gz");
assert.equal(sha("coverage/"+file),sha256);
assert.equal(saved.audit.identicalBuilds, 2);
assert.equal(saved.screens,sha(evidence));
assert.deepEqual(saved.routes,required);
assert(saved.built >= required.length && saved.sharp && saved.sqlite);
for (const [path, hash] of Object.entries(saved.hashes)) assert.equal(sha(path),hash,path);
execFileSync(process.execPath, ["scripts/check-main-access.mjs"], {stdio:"inherit"});
console.log("Clean install", commit.slice(0,12), saved.built, "routes. SQLite and sharp verified.");
