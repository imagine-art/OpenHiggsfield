// Score two prior studio exports without model downloads. Use --run with the scorer and FFmpeg on PATH.
import { scoreRun } from "./eval/lib/metrics.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";
const base = resolve("coverage/scorer-local");
const samples = [
  ["ink", "coverage/region-edit/390-edit-result.png", "image", ["#24ad9a","#ff8935","#163e59","#929292"]],
  ["control","coverage/region-edit/390-edit-result.png","image",["#d900ef","#ff00ff","#a000ff","#6100fb","#ed00da","#fb0ccb"]],
  ["film","coverage/kinetic-motion/1440-motion.mp4","video",["#146dab","#f8c45e","#edf2fc"]],
];
const file = name=>resolve(base,name);
const hash = path=>createHash("sha256").update(readFileSync(path)).digest("hex");
const data = name=>JSON.parse(readFileSync(file(name),"utf8"));
const [flag]=process.argv.slice(2);
if(flag){
  assert.equal(flag,"--run");
  mkdirSync(base,{recursive:true});
  const jobs = samples.map(([id,path,kind,palette])=>{
    const filename=id+"."+path.split(".").at(-1);
    copyFileSync(path,file(filename));
    return {id,status:"succeeded",metrics:["palette"],request:{params:{palette}},outputs:[{kind,file:filename}]};
  });
  writeFileSync(file("run.json"),JSON.stringify({runId:"local-palette",suite:"studio-files"}));
  writeFileSync(file("jobs.jsonl"),jobs.map(j=>JSON.stringify(j)).join("\n")+"\n");
  const r=await scoreRun(base,{device:"cpu",metrics:"palette",force:true,env:{...process.env,HF_HUB_OFFLINE:"1"}});
  assert(r.ok,r.reason);
}
const {jobs,skipped}=data("metrics.json");
assert.deepEqual(skipped,{});
for(const [id,path] of samples){
  assert.equal(hash(path),hash(file(id+"."+path.split(".").at(-1))));
  assert(Number.isFinite(jobs[id].paletteFit)&&Number.isFinite(jobs[id].paletteCover),JSON.stringify(jobs[id]));
  assert(!jobs[id]._notes);
  console.log(id,jobs[id].paletteFit,jobs[id].paletteCover);
}
assert(jobs.ink.paletteCover>jobs.control.paletteCover);
assert(jobs.ink.paletteFit<2.3 && jobs.control.paletteFit>50);
assert(jobs.film.paletteFit<10 && jobs.film.paletteCover>.5);
