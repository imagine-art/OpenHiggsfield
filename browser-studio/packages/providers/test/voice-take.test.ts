import {expect, test, vi} from 'vitest';
import {voiceTake, type VoiceTake} from '../src/adapters/voice-take.ts';

const clone:VoiceTake={kind:'clone',remote:true,consent:true,recording:new Blob(['abc'],{type:'audio/wav'}),language:'English',text:'The morning train.',referenceText:'The tracks are clear.'};
test('clone consent and each provider charge gate the upload and speech',async()=>{
  const fetch = vi.fn(), approveTransfer = vi.fn(()=>false);
  const context={key:'test',url:'',fetch,approveTransfer};
  await expect(voiceTake(context,{...clone,consent:false})).rejects.toThrow(/permission/);
  expect(approveTransfer).not.toHaveBeenCalled();
  await expect(voiceTake(context,clone)).rejects.toThrow(/declined/);
  expect(fetch).not.toHaveBeenCalled();
});
test('approved voice embedding feeds Qwen speech and only the queue sees credentials',async()=>{
  const queue='https://queue.fal.run/fal-ai/qwen-3-tts/requests/example';
  const job={status_url:queue+'/status',response_url:queue,cancel_url:queue+'/cancel'};
  const replies:unknown[]=[job,{status:'COMPLETED'},{speaker_embedding:{url:'https://fal.media/voice'}},job,{status:'COMPLETED'},{audio:{url:'https://fal.media/take'}}];
  const fetch=vi.fn(async (_url: RequestInfo|URL,_init?:RequestInit)=>replies.length?Response.json(replies.shift()):new Response('speech'));
  const approveTransfer=vi.fn(()=>true);
  const result=await voiceTake({key:'example',url:'',approveTransfer,fetch},clone);
  expect(await result.text()).toBe('speech');
  expect(approveTransfer).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetch.mock.calls[0]![1]!.body))).toMatchObject({audio_url:'data:audio/wav;base64,YWJj',reference_text:clone.referenceText});
  expect(JSON.parse(String(fetch.mock.calls[3]![1]!.body))).toMatchObject({text:clone.text,speaker_voice_embedding_file_url:'https://fal.media/voice'});
  expect(fetch.mock.calls.at(-1)![1]!.headers).toEqual({});
});
test('local design posts to the same helper without a key',async()=>{
  const fetch=vi.fn(async (_url:RequestInfo|URL,_init?:RequestInit)=>new Response('speech',{headers:{'content-type':'audio/wav'}}));
  await voiceTake({key:'',url:'',fetch},{kind:'design',description:'Calm',text:'Hello',language:'Auto'});
  expect(fetch.mock.calls[0]![0]).toBe('/api/voice-tools');
  expect((fetch.mock.calls[0]![1]?.body as FormData).get('description')).toBe('Calm');
});
