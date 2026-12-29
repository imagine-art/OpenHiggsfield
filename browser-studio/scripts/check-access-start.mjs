// Run from browser-studio after npm ci and npm run build. Only loopback GETs.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {access,readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

await access('node_modules/vite');
await access('apps/web/dist/index.html');
const reserve=createServer();
reserve.listen(0,'127.0.0.1');
await once(reserve,'listening');
const {port}=reserve.address();
reserve.close();
await once(reserve,'close');

const base='http://127.0.0.1:'+port;
const load=async path=>{
  assert.match(path,/^\/(?:api\/health|notebook\/[a-zA-Z0-9/.\-]+|assets\/[a-zA-Z0-9_.\-]+)?$/);
  const response=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(3000)});
  assert.equal(response.status,200,path);
  return Buffer.from(await response.arrayBuffer());
};
// Avoid inheriting any provider settings, credentials, proxies or live launcher configuration.
const env={PATH:process.env.PATH,PORT:String(port),CI:'1',npm_config_offline:'true',
  npm_config_userconfig:join(process.cwd(),'node_modules','.unused-npmrc'),npm_config_ignore_scripts:'true'};
for(const name of ['TMPDIR','TEMP','TMP','SystemRoot','ComSpec','PATHEXT'])if(process.env[name])env[name]=process.env[name];
const launcher=spawn(process.execPath,['scripts/start.mjs','--no-open'],{env,stdio:['ignore','pipe','inherit']});
const exit=once(launcher,'exit');
let output='';
launcher.stdout.on('data',data=>{output+=data.toString()});
try{
  for(let n=0;n<300&&!output.includes('OpenHiggsfield is at')&&launcher.exitCode===null;n++)await pause(100);
  assert.match(output,/OpenHiggsfield is at/,'Launcher failed to announce readiness');
  assert.ok(JSON.parse((await load('/api/health')).toString()).ok);
  const index=await load('/');
  assert.ok(index.equals(await readFile('apps/web/dist/index.html')));
  const scripts=[...index.toString().matchAll(/src="\.\/(assets\/[^"]+\.js)"/g)];
  assert.ok(scripts.length>0);
  for(const [,name] of scripts)assert.ok((await load('/'+name)).equals(await readFile('apps/web/dist/'+name)));
  for(const name of ['Studio-Colab.ipynb','NOTICE-colab.txt','LICENSE-colab.txt','licenses/Fuobe-MIT.txt']){
    const bytes=await load('/notebook/'+name);
    assert.ok(bytes.equals(await readFile(name.includes('/')?'../'+name:'../runtime/'+name)),name);
  }
  console.log('Clean launcher served health, HTML, '+scripts.length+' entry script(s) and four notebook resources intact.');
}finally{
  if(launcher.exitCode===null)launcher.kill('SIGTERM');
  const [code]=await exit;
  assert.equal(code,0,'Launcher exit');
  await assert.rejects(fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)}));
  console.log('Launcher and its temporary loopback helper have stopped.');
}
