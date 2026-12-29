import type { ProviderContext } from '@openhiggsfield/contracts';
import { callJson, FinalError, poll } from '../http.ts';

// https://elevenlabs.io/docs/api-reference/dubbing/create-project
// https://elevenlabs.io/docs/api-reference/dubbing/language-targets/get-language-target
const root = 'https://api.elevenlabs.io/v1/dubbing/project';
interface Job { id:string; language:string }

async function collect(c:ProviderContext,url:string) {
  const address = new URL(url);
  if (address.protocol !== 'https:' || !/(^|\.)(storage\.googleapis\.com|elevenlabs\.io)$/.test(address.hostname))
    throw Error('Unrecognized file host. Collect your dub at ElevenLabs.');
  const response = await (c.fetch ?? fetch)(address, { signal: c.signal, redirect: 'error', credentials: 'omit' });
  if (!response.ok) throw Error('The download link expired. Collect your dub again.');
  const blob=await response.blob();
  if (!blob.size) throw Error('The download was empty. Collect your dub again.');
  return blob;
}

/** Retrying collection only uses GET. A stopped download must never repeat a paid POST. */
export async function dub(c:ProviderContext, media:Blob, target:string, options:{
  resume?:Job; subtitles?:(file:Blob)=>void;
}={}) {
  if (!c.key || !/^[a-z]{2,3}$/.test(target)) throw Error('Connect ElevenLabs and select a language.');
  c.signal?.throwIfAborted();
  const headers = { 'xi-api-key': c.key };
  let job=options.resume;
  if (!job) {
    if (c.approveTransfer && !c.approveTransfer('dubbing_v2.5', 'Upload one '+media.type+' clip ('+media.size+' bytes) for '+target+' dubbing.'))
      throw Error('Cancelled. No clip sent.');
    c.signal?.throwIfAborted();
    const body = new FormData();
    body.append('file', media, 'clip.' + (media.type.includes('webm') ? 'webm' : media.type.includes('quicktime') ? 'mov' : 'mp4'));
    body.append('target_language', target);
    body.append('model_id', 'dubbing_v2.5');
    const project = await callJson('ElevenLabs', root, c, { body, headers, paid: true });
    job = {id:project.project_id,language:project.language_ids?.[0]};
  }
  const {id,language}=job;
  if (![id,language].every(v=>typeof v==='string' && /^[a-zA-Z0-9_-]+$/.test(v)))
    throw Error('No dubbing target returned. Check ElevenLabs before submitting again.');
  c.onAccepted?.({id,language});
  const result = await poll('ElevenLabs', c, 5, async () => {
    c.signal?.throwIfAborted();
    const status = await callJson('ElevenLabs', root + '/' + id + '/language/' + language, c, { headers });
    if (status.target_language && status.target_language!==target) throw new FinalError('This project is in another language. Check your dub at ElevenLabs.');
    if (status.status==='failed' || status.status==='stale') throw new FinalError('The dub is unavailable. Check project '+id+' at ElevenLabs.');
    c.onStatus?.(status.status==='completed'?'Downloading your dub':status.status==='queued'?'Waiting for ElevenLabs':'Dubbing your clip');
    return status.status === 'completed' ? status : undefined;
  }, 120);
  if (!result.outputs?.lossless_audio) throw Error('No audio was returned. Check your dub at ElevenLabs.');
  const audio=await collect(c,result.outputs.lossless_audio);
  if (options.subtitles && result.outputs.subtitles) {
    try { options.subtitles(await collect(c,result.outputs.subtitles)); }
    catch { c.signal?.throwIfAborted(); } // An optional VTT cannot cost the user their paid audio.
  }
  return audio;
}
