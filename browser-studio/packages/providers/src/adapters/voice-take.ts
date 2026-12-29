/** Qwen3-TTS, DeepFilterNet and optional own-key speech operations.
 * https://fal.ai/models/fal-ai/qwen-3-tts/clone-voice/1.7b/api
 * https://fal.ai/models/fal-ai/qwen-3-tts/text-to-speech/1.7b/api
 * https://fal.ai/models/fal-ai/qwen-3-tts/voice-design/1.7b/api
 * https://elevenlabs.io/docs/api-reference/audio-isolation/convert
 */
import type { ProviderContext } from '@openhiggsfield/contracts';
import { call, callJson, download, FinalError, poll, toDataUrl } from '../http.ts';

export type VoiceTake = {remote?:boolean} & (
  {kind:'design'; language:string; text:string; description:string} |
  {kind:'clone'; language:string; text:string; recording:Blob; consent:boolean; referenceText?:string} |
  {kind:'clean'; recording:Blob}
);
function localRoute() {
  const path='/api/voice-tools';
  if (typeof location==='undefined') return path;
  if (location.protocol!=='http:' || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))
    throw Error('Open the local studio page to use these voice tools.');
  return location.port==='5187' ? 'http://127.0.0.1:'+(import.meta.env.VITE_HELPER_PORT||'4747')+path : path;
}
export async function voiceSetup(context: ProviderContext = {key:'',url:''}) {
  const data = await callJson('Studio voice tools',localRoute()+'?setup',context,{method:'POST'});
  return {clone:data?.clone===true,design:data?.design===true,clean:data?.clean===true};
}

function approval(context: ProviderContext, name:string, details:string) {
  context.signal?.throwIfAborted();
  if (!context.key) throw Error('Connect your own key in Sources first.');
  if (!context.approveTransfer?.(name, details)) throw Error('Submission declined. Check any earlier submissions before trying again.');
}
async function submit(context: ProviderContext, model:string, body:Record<string,unknown>) {
  const base = 'https://queue.fal.run/';
  const headers = {authorization:'Key '+context.key};
  const job = await callJson('fal',base+'fal-ai/qwen-3-tts/'+model+'/1.7b',context,{json:body, headers, paid:true});
  if (![job.status_url,job.response_url,job.cancel_url].every(u=>typeof u==='string'&&u.startsWith(base)))
    throw Error('Check your fal history. Its job links could not be read.');
  const cancel = () => { void call('fal',job.cancel_url,{...context,signal:AbortSignal.timeout(5000)},{method:'PUT',headers}).catch(()=>{}); };
  if (context.signal?.aborted) { cancel(); context.signal.throwIfAborted(); }
  context.signal?.addEventListener('abort',cancel,{once:true});
  try {
    await poll('fal',context,2,async () => {
      const state = await callJson('fal',job.status_url,context,{headers});
      if (state.status === 'COMPLETED') {
        if (state.error) throw new FinalError('Voice generation failed. Check the job in fal.');
        return true;
      }
      context.onStatus?.(state.status==='IN_QUEUE' ? 'Waiting for fal' :
        model==='clone-voice' ? 'Reading the approved voice' : 'Making speech');
    });
    return await callJson('fal',job.response_url,context,{headers});
  } finally {
    context.signal?.removeEventListener('abort',cancel);
  }
}

export async function voiceTake(context:ProviderContext, input:VoiceTake):Promise<Blob> {
  context.signal?.throwIfAborted();
  if (input.kind==='clone' && input.consent!==true) throw Error('Confirm permission to clone this voice.');
  if (input.kind!=='design' && !input.recording?.size) throw Error('Record or choose a voice first.');
  if (input.kind!=='clean' && (!input.text.trim() || input.text.length>500)) throw Error('Write up to 500 characters to speak.');
  if (input.kind==='design' && !input.description.trim()) throw Error('Describe a voice first.');
  if (!input.remote) {
    const form = new FormData();
    form.set('kind',input.kind);
    if (input.kind!=='clean') { form.set('text', input.text); form.set('language',input.language); }
    if (input.kind!=='design') form.set('recording',input.recording,'speech.wav');
    if (input.kind==='clone') { form.set('consent','yes'); form.set('reference',input.referenceText??''); }
    if (input.kind==='design') form.set('description',input.description);
    context.onStatus?.(input.kind==='clean'?'Separating speech on this computer':'Making speech on this computer');
    const result = await call('Studio voice tools',localRoute(),context,{body:form});
    const blob = await result.blob();
    if (!blob.size || !blob.type.startsWith('audio/')) throw Error('Check local voice setup and try again.');
    return blob;
  }
  if (input.kind==='clean') {
    approval(context,'Speech isolation','Upload '+input.recording.size+' bytes of audio to ElevenLabs.');
    const body = new FormData();
    body.append('audio',input.recording,'recording.wav');
    context.onStatus?.('Removing background sound with ElevenLabs');
    const res = await call('ElevenLabs','https://api.elevenlabs.io/v1/audio-isolation',context,{
      body, headers:{'xi-api-key':context.key}, paid:true,
    });
    return res.blob();
  }
  const speech = {text:input.text,language:input.language,max_new_tokens:2048};
  let result;
  if (input.kind==='clone') {
    const reference = input.referenceText ? {reference_text:input.referenceText} : {};
    approval(context,'Qwen3 voice clone','Upload the approved sample ('+input.recording.size+' bytes) and transcript to fal. Speech requires a second approval.\n'+(input.referenceText??''));
    context.onStatus?.('Sending the voice sample to fal');
    const sample = await submit(context,'clone-voice',{audio_url:await toDataUrl(input.recording),...reference});
    const url = sample.speaker_embedding?.url;
    if (typeof url!=='string'||!url.startsWith('https://')) throw Error('fal returned no voice. Check the clone in your account.');
    approval(context,'Qwen3 cloned speech','Use the approved voice in '+input.language+'.\n'+input.text);
    result = await submit(context,'text-to-speech',{...speech,...reference,speaker_voice_embedding_file_url:url});
  } else {
    approval(context,'Qwen3 voice design',[input.description,input.language,input.text].join('\n'));
    context.onStatus?.('Sending the voice description to fal');
    result = await submit(context,'voice-design',{...speech,prompt:input.description});
  }
  if (typeof result.audio?.url!=='string'||!result.audio.url.startsWith('https://')) throw Error('No sound was returned. Check your fal history.');
  context.onStatus?.('Collecting the recording');
  return download('fal',result.audio.url,context);
}
