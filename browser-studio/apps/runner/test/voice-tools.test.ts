import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {checkRecording, processVoice} from '../src/voice-tools.ts';

test('private samples need fresh consent before any processing',async()=>{
  const form = new FormData();
  form.set('kind','clone');
  await assert.rejects(processVoice(form,new AbortController().signal),/permission/);
});
test('the runner accepts a bounded mono sample and rejects mislabeled or truncated files',()=>{
  const pcm = Buffer.alloc(44+24000*2*2);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length-8,4);
  pcm.write('WAVEfmt ',8); pcm.writeUInt32LE(16,16); pcm.writeUInt16LE(1,20);
  pcm.writeUInt16LE(1,22); pcm.writeUInt32LE(24000,24); pcm.writeUInt16LE(16,34);
  pcm.write('data',36); pcm.writeUInt32LE(pcm.length-44,40);
  checkRecording(pcm,true);
  assert.throws(()=>checkRecording(pcm,false),/five minutes/);
  assert.throws(()=>checkRecording(pcm.subarray(0,-1),true),/clear speech/);
  assert.throws(()=>checkRecording(Buffer.from('https://invalid.local/'),true),/clear speech/);
});
