// Check the MP3 worker that Next built and serves on a disposable installation.
// This uses synthesized test tones. No upload, device recording or provider is involved.
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const [mode, port, project] = process.argv.slice(2);
const out = "coverage/audio-worker/";
const hash = data => createHash("sha256").update(data).digest("hex");
const path = n => out + n + ".mp3";
const report = out + "playback.json";
const source = hash(Buffer.concat(["src/components/av/mp3.worker.ts", "src/lib/av/glint.ts",
  "src/lib/av/mp3-encode.ts", "public/vendor/glint-b4b3f45f.wasm"].map(file => readFileSync(file))));

if (mode) {
  assert(mode === "--run" && /^\d+$/.test(port) && project);
  const dir = join(project, ".next/static/chunks");
  const origin = "http://127.0.0.1:" + port;
  const boot = /"(static\/chunks\/turbopack-worker-[\w~-]+\.js)",(\["static\/chunks\/[\w~-]+\.js"(?:,"static\/chunks\/[\w~-]+\.js")*\])/g;
  let entry;
  for (const f of readdirSync(dir).filter(name => name.endsWith(".js"))) {
    const text = readFileSync(join(dir, f), "utf8");
    if (!text.includes("No sound to convert")) continue;
    for (const [,loader,list] of text.matchAll(boot)) {
      const modules = JSON.parse(list);
      const first = readFileSync(join(project,".next",modules[0]),"utf8");
      if (!first.includes("glint-b4b3f45f.wasm") || !first.includes("self.onmessage")) continue;
      entry = {loader,modules};
      break;
    }
    if (entry) break;
  }
  assert(entry, "Missing production MP3 worker");
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const samples = [];
  try {
    const page = await browser.newPage({serviceWorkers:"block"});
    await page.route("**/*", route => {
      const req=route.request();
      return new URL(req.url()).origin===origin && req.method()==="GET" ? route.continue():route.abort();
    });
    await page.goto(origin + "/api/status");
    mkdirSync(out,{recursive:true});
    for(const channels of [1,2]){
      const result = await page.evaluate(async ({entry,channels}) => {
        const modules=entry.modules.map(name=>"/_next/"+name);
        const link = new URL("/_next/"+entry.loader,location.origin);
        // Next sends a stack to its classic-worker bootstrap, with the runtime first.
        link.hash = "#params="+encodeURIComponent(JSON.stringify([modules.reverse(),"","/_next/"]));
        const worker = new Worker(link);
        const rate=44100;
        const signal = await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error("MP3 worker timed out")),20000);
          worker.onerror=e=>reject(Error(e.message));
          worker.onmessage=({data})=>{
            if(data.type==="error"){reject(Error(data.message));return;}
            if(data.type==="ready"){
              worker.postMessage({type:"start",channels,sampleRate:rate,kbps:128});
              const block=Array.from({length:channels},(_,c)=>Float32Array.from(
                {length:rate*2},(_,n)=>0.3*Math.sin(2*Math.PI*(c?710:440)*n/rate)));
              worker.postMessage({type:"block",block},block.map(c=>c.buffer));
            } else if(data.type==="next")worker.postMessage({type:"end"});
            else if(data.type==="done"){
              clearTimeout(timer);
              resolve(new Blob(data.parts,{type:"audio/mpeg"}));
            }
          };
        }).finally(()=>worker.terminate());
        const dec=new OfflineAudioContext(channels,rate*3,rate);
        const bytes=await signal.arrayBuffer();
        const pcm=await dec.decodeAudioData(bytes.slice(0));
        const frequencies=Array.from({length:pcm.numberOfChannels},(_,c)=>{
          const x=pcm.getChannelData(c);
          let crossings=0;
          for(let n=rate/2;n<rate*1.5;n++)if(x[n-1]<0 && x[n]>=0)crossings++;
          return crossings;
        });
        return {bytes:[...new Uint8Array(bytes)],frequencies,channels:pcm.numberOfChannels,seconds:pcm.duration};
      },{entry,channels});
      const {bytes,...playback}=result;
      const file=Buffer.from(bytes);
      writeFileSync(path(channels),file);
      samples.push({...playback,sha:hash(file)});
    }
    writeFileSync(report,JSON.stringify({samples,source},null,2)+"\n");
  } finally {await browser.close();}
}
const saved=JSON.parse(readFileSync(report,"utf8"));
assert.equal(saved.source,source);
assert.deepEqual(saved.samples.map(r=>r.channels),[1,2]);
for(const row of saved.samples){
  const bytes=readFileSync(path(row.channels));
  assert.equal(hash(bytes),row.sha);
  assert(bytes.length>30000&&bytes.length<35000);
  assert(Math.abs(row.seconds-2)<0.1);
  assert(Math.abs(row.frequencies[0]-440)<3);
  if(row.channels===2)assert(Math.abs(row.frequencies[1]-710)<3);
}
console.log("Production MP3 worker verified, both tones decoded on the expected channels.");
