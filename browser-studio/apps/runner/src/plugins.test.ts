import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { slackAction } from './plugins.ts';

const signal = new AbortController().signal;
const auth = 'Bearer xoxb-fake-offline-test';
const ask = {action:'send', channel:'C123456', thread:'1234567890.123456', picture:'iVBORw0KGgoAAA==',confirm:true};

test('No channel, wrong token, unsupported methods or unreviewed transfers cannot reach Slack', async () => {
  const forbidden: typeof fetch = async () => { throw Error('Should never be called'); };
  await assert.rejects(slackAction({...ask, confirm:false},auth,forbidden,signal),/Review/);
  await assert.rejects(slackAction({...ask, channel:'bad'},auth,forbidden,signal),/channel/);
  await assert.rejects(slackAction({...ask, action:'files.delete'},auth,forbidden,signal),/Review/);
  await assert.rejects(slackAction(ask,'',forbidden,signal),/bot token/);
});
test('One reviewed image, one selected thread, no credential on file host, undo and revoke', async () => {
  const sent:string[] = [];
  const get: typeof fetch = async (path,init) => {
    const url = new URL(String(path));
    sent.push(url.pathname);
    const body = init?.body as URLSearchParams;
    if (url.host === 'files.slack.com') {
      assert.equal(new Headers(init?.headers).has('authorization'),false);
      assert.ok(init?.body instanceof Uint8Array);
      return new Response('OK');
    }
    assert.equal(url.origin,'https://slack.com');
    assert.equal(new Headers(init?.headers).get('authorization'),auth);
    switch(url.pathname) {
      case '/api/files.getUploadURLExternal': return Response.json({ok:true,upload_url:'https://files.slack.com/upload/test',file_id:'F999999'});
      case '/api/files.completeUploadExternal':
        assert.equal(body.get('thread_ts'),ask.thread);
        assert.equal(body.get('channel_id'),ask.channel);
        return Response.json({ok:true,files:[{id:'F999999'}]});
      case '/api/files.delete':
        assert.equal(body.get('file'),'F999999');
        return Response.json({ok:true});
      case '/api/auth.revoke': return Response.json({ok:true,revoked:true});
      default: throw Error('Unrecognized method');
    }
  };
  assert.deepEqual(await slackAction(ask,auth,get,signal),{file:'F999999'});
  assert.deepEqual(await slackAction({action:'undo',file:'F999999',confirm:true},auth,get,signal),{removed:true});
  assert.deepEqual(await slackAction({action:'revoke',confirm:true},auth,get,signal),{revoked:true});
  assert.equal(sent.length,5);
});
test('Revocation is visible and uploads refuse other hosts',async()=>{
  await assert.rejects(slackAction({action:'connect'},auth,async()=>Response.json({ok:false,error:'token_revoked'}),signal),/disconnected/);
  let attempts = 0;
  await assert.rejects(slackAction(ask,auth,async()=> {
    attempts++;
    return Response.json({ok:true,upload_url:'https://example.org/upload/test',file_id:'F123456'});
  },signal));
  assert.equal(attempts,1);
});

import { transfers } from './plugins-blender.ts';

function minimalGlb(external=false) {
  const text=JSON.stringify({asset:{version:'2.0'},buffers:[external ? {uri:'outside.bin'} : {byteLength:4}],meshes:[{}],images:[{bufferView:0}]});
  const json=Buffer.from(text.padEnd(Math.ceil(text.length/4)*4));
  const payload=Buffer.alloc(32+json.length);
  payload.write('glTF'); payload.writeUInt32LE(2,4); payload.writeUInt32LE(payload.length,8);
  payload.writeUInt32LE(json.length,12);payload.write('JSON',16);json.copy(payload,20);
  payload.writeUInt32LE(4,json.length+20);payload.write('BIN',json.length+24);
  return payload;
}
test('Blender connection requires approval, has separate scopes and releases a single embedded GLB once',()=>{
  const run=transfers();
  const empty=Buffer.alloc(0);
  const {ticket,code}=run(true,'','open',empty) as {ticket:string;code:string};
  assert.throws(()=>run(false,code,'take',empty));
  assert.throws(()=>run(true,code,'status',empty));
  const scene=Buffer.from(JSON.stringify({anchor:'Selected cube',version:'4.3.0'}));
  const {receiver}=run(false,code,'connect',scene) as {receiver:string};
  assert.throws(()=>run(false,code,'connect',scene));
  assert.throws(()=>run(false,code,'approve',minimalGlb()));
  assert.throws(()=>run(true,ticket,'approve',minimalGlb(true)));
  assert.throws(()=>run(false,code,'take',empty));
  run(true,ticket,'approve',minimalGlb());
  assert.throws(()=>run(false,code,'take',empty));
  assert.deepEqual(run(false,receiver,'take',empty),minimalGlb());
  assert.throws(()=>run(false,receiver,'take',empty));
  run(false,receiver,'finish',Buffer.from('{"imported":true}'));
  assert.equal((run(true,ticket,'status',empty) as {stage:string}).stage,'imported');
});
test('Blender disconnect and expiry invalidate both credentials',()=>{
  let now=0;
  const run=transfers(()=>now);
  const empty=Buffer.alloc(0);
  for(const revoke of [true,false]){
    const {ticket,code}=run(true,'','open',empty) as {ticket:string;code:string};
    if(revoke) run(true,ticket,'close',empty);
    else now+=600_001;
    assert.throws(()=>run(true,ticket,'status',empty));
    assert.throws(()=>run(false,code,'connect',empty));
  }
});
