// Check the deployed files, including lazy chunks, against the declared sources.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MODELS, RUNTIME } from '../packages/on-device/src/vendor/massless/image-models.js';

const root = fileURLToPath(new URL('..',import.meta.url));
const built = join(root,'apps/web/dist');
const files = await readdir(built,{recursive:true});
const banned = /@ffmpeg|ffmpeg-core|migan_pipeline|andraniksargsyan\/migan|phonemizer\.js|espeak-ng|\bA?GPL-3\.0\b/i;
for (const filename of files.filter(f => /\.(?:js|mjs|html|txt)$/i.test(f))) {
  assert.doesNotMatch(await readFile(join(built,filename),'utf8'), banned, filename);
}
const credits = await readFile(join(built,'third-party-notices.txt'),'utf8');
assert.equal(credits,await readFile(join(root,'apps/web/public/third-party-notices.txt'),'utf8'));
for(const term of ['oflow ', 'mp4-muxer ', 'mp4box ', 'Copyright (c) Microsoft Corporation', 'CMUdict', 'Kokoro-82M', 'mini-pixel-art', 'massless'])
  assert.ok(credits.includes(term),term);
// Vite fingerprints the two packaged runtimes. miniPaint ships its own AVIF
// codec and icons at the fixed paths documented in vendor/minipaint/UPSTREAM.md.
const wasm = files.filter(f=>f.endsWith('.wasm'));
const codec = 'vendor/minipaint/assets/4d9c0a1afef994fa383f.wasm';
const runtimes = [
  ['assets/ort-wasm-simd-threaded-', 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'],
  ['assets/dotlottie-player-', 'node_modules/@lottiefiles/dotlottie-web/dist/dotlottie-player.wasm'],
];
assert.equal(wasm.length,runtimes.length+1);
assert.ok(wasm.includes(codec));
for (const [prefix,source] of runtimes) {
  const name = wasm.find(file=>file.startsWith(prefix));
  assert.ok(name,source);
  assert.deepEqual(await readFile(join(built,name)),await readFile(join(root,source)),name);
}
const icons = ['external','gradient','grid'].map(name=>'vendor/minipaint/images/icons/'+name+'.png');
for (const name of [codec,...icons]) {
  assert.deepEqual(await readFile(join(built,name)),await readFile(join(root,'apps/web/public',name)),name);
}
const manifest = JSON.parse(await readFile(join(root,'docs/preview-media.json'),'utf8'));
// The comparison tool also ships one transparent derivative of our own product picture.
// Check both copies, the original input, the model manifest and the recorded output digest.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = JSON.parse(await readFile(join(root,'docs/local-runs/cutout.json'),'utf8'));
const cutout = 'example-cutout.png';
const input = 'docs/local-runs/cutout-source.jpg';
const revision = '8e72726f035efc3d1918c96b020d536f2b69ba0c';
assert.equal(report.input,input);
assert.equal(report.file,'apps/web/public/'+cutout);
assert.equal(report.model,'U²-NetP');
assert.equal(report.licence,'Apache-2.0');
assert.equal(report.weights,'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8');
assert.equal(report.sha256,'5512b373c1f8a2601e9eccd32434c15ef7c12dffd42b036fa531cec524cd5f09');
assert.equal(report.networkRequests,0);
assert.equal(report.reopened,true);
assert.equal(report.backend,'wasm');
const subject = await readFile(join(root,'packages/on-device/src/subject-worker.js'),'utf8');
assert.ok(subject.includes('https://huggingface.co/nfa04/u2netp-onnx/resolve/'+revision+'/u2netp.onnx'));
assert.ok(subject.includes(report.weights));
assert.match(credits,/U²-NetP, by [^\n]+\nApache-2\.0\nhttps:\/\/huggingface\.co\/nfa04\/u2netp-onnx\/tree\//);
assert.ok(credits.includes('https://huggingface.co/nfa04/u2netp-onnx/tree/'+revision));
assert.ok(credits.includes('https://github.com/danielgatis/rembg'));
assert.equal(sha(await readFile(join(root,input))),'08662093f10f10ea21812ed9d462ce112ee289c68c17c12169a5039648f31150');
for (const item of [...manifest,{path:cutout,bytes:report.bytes,sha256:report.sha256}]) {
  const content = await readFile(join(built,item.path));
  assert.equal(content.length,item.bytes,item.path);
  assert.equal(sha(content),item.sha256,item.path);
  assert.ok(content.equals(await readFile(join(root,'apps/web/public',item.path))),item.path);
}
assert.deepEqual(files.filter(f=>/\.(?:mp4|webm|avif|gif|webp|png|jpe?g|wav|mp3|flac|ogg|onnx|bin)$/i.test(f)).sort(),
  [...manifest.map(x=>x.path),cutout,...icons].sort());
assert.deepEqual(Object.keys(MODELS).sort(),['birefnet','depth','esrgan','modnet']);
for (const item of [...Object.values(MODELS),RUNTIME]) {
  assert.match(item.license,/^(?:MIT|Apache-2\.0|BSD-3-Clause)$/);
  for (const file of item.files ? Object.values(item.files) : [item.lib,item.wasm]) {
    assert.ok(file.size > 0);
    assert.match(file.sha256,/^[a-f0-9]{64}$/);
    assert.match(file.url,/^(?:https:\/\/huggingface\.co\/.+\/resolve\/[a-f0-9]{40}\/|https:\/\/cdn\.jsdelivr\.net\/(?:gh\/.+@[a-f0-9]{40}\/|npm\/onnxruntime-web@1\.30\.0\/))/);
  }
}
// Exercise the actual shipped worker. Both precision settings must fill a
// high-contrast hole, keep every outside pixel intact and issue no fetches.
const workerFile = files.find(f=>f.includes('/image-ai-worker-')&&f.endsWith('.js'));
assert.ok(workerFile);
globalThis.self = {};
let network = 0;
globalThis.fetch = async () => { network++; throw Error('Unexpected transfer'); };
await import(pathToFileURL(join(built,workerFile)));
for (const method of ['texture','detail']) {
  const w=64,h=64, hole=new Uint8Array(w*h), rgba=new Uint8ClampedArray(w*h*4);
  for (let i=0;i<hole.length;i++) {
    const x=i%w,y=Math.floor(i/w);
    hole[i]=Number(x>24&&x<40&&y>24&&y<40);
    rgba.set(hole[i]?[255,0,0,255]:[20+x,130+y,170,255],i*4);
  }
  const source = rgba.slice();
  const done=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Repair worker timed out.')),5000);
    self.postMessage=message=>{
      if(message.type==='progress') return;
      clearTimeout(timer);
      resolve(message);
    };
    self.onmessage({data:{id:1,type:'erase',payload:{method,rgba,hole,w,h}}});
  });
  assert.equal(done.type,'done',done.message);
  assert.equal(done.result.backend,'cpu');
  const result=done.result.data;
  for(let i=0;i<hole.length;i++) {
    if(hole[i]) assert.ok(result[i*4+2]>120);
    else assert.deepEqual(result.subarray(i*4,i*4+4),source.subarray(i*4,i*4+4));
  }
  assert.equal(network,0);
}
console.log('Verified preview inventory, original cutout input and result, packaged credits, runtimes, permitted image models and two offline repair modes.');
