import toWav from 'audiobuffer-to-wav';
import type { ProviderContext } from '@openhiggsfield/contracts';
import { voiceTake } from '@openhiggsfield/providers';
import { decodeSpeech } from '../../kit/speech-cut.ts';

export const wave = (buffer:AudioBuffer) => new Blob([toWav(buffer)],{type:'audio/wav'});

export async function mono(buffer:AudioBuffer, rate:number, pad=0) {
  const context=new OfflineAudioContext(1,Math.round((buffer.duration+pad)*rate),rate);
  const source=context.createBufferSource();
  source.buffer=buffer;
  source.connect(context.destination);
  source.start();
  return context.startRendering();
}

export async function cloneSample(buffer:AudioBuffer) {
  if (buffer.duration<2 || buffer.duration>30) throw Error('Use the trim tool to choose 2 to 30 seconds of clear speech.');
  const sample=await mono(buffer,24000);
  if (!sample.getChannelData(0).some(n=>Math.abs(n)>.001)) throw Error('That sample is silent. Record again closer to the microphone.');
  return wave(sample);
}

/** Align the enhanced centre voice and preserve the original stereo residual.
 * Both at unity reconstruct the input, including the last partial analysis window. */
export function separateChannel(original:Float32Array, speech:Float32Array) {
  const background=original.slice();
  for (let i=0;i<Math.min(background.length,speech.length);i++) background[i]=original[i]!-speech[i]!;
  return background;
}

export async function isolateVoice(buffer:AudioBuffer, signal:AbortSignal, onStatus:(msg:string)=>void, remote?:ProviderContext) {
  if (buffer.duration>300 || buffer.duration<.1) throw Error('Use a recording from a tenth of a second to five minutes long.');
  signal.throwIfAborted();
  onStatus('Preparing the recording');
  // DeepFilterNet compensates for delay by shortening the file. Pad before the transform.
  const recording=wave(await mono(buffer,48000,remote?0:.15));
  const file=await voiceTake({...remote,key:remote?.key??'',url:'',signal,onStatus},{kind:'clean',recording,remote:!!remote});
  signal.throwIfAborted();
  const decoded=await decodeSpeech(file,buffer.sampleRate);
  if (decoded.duration+.1<buffer.duration) throw Error('The cleaned recording ended early. Check the source and retry.');
  const speech=decoded.numberOfChannels===1 ? decoded : await mono(decoded,buffer.sampleRate);
  signal.throwIfAborted();
  const options={length:buffer.length,sampleRate:buffer.sampleRate};
  const voice=new AudioBuffer({...options,numberOfChannels:1});
  voice.copyToChannel(speech.getChannelData(0).subarray(0,buffer.length),0);
  const background=new AudioBuffer({...options,numberOfChannels:Math.min(2,buffer.numberOfChannels)});
  for(let c=0;c<background.numberOfChannels;c++)
    background.copyToChannel(separateChannel(buffer.getChannelData(c),voice.getChannelData(0)),c);
  return {voice,background};
}

export function editChannel(source:Float32Array, start:number, end:number, replacement?:Float32Array) {
  if (!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>source.length||end<=start)
    throw Error('Choose a range inside the recording. The end must follow the start.');
  if (!replacement) return source.slice(start,end);
  const next=new Float32Array(source.length-(end-start)+replacement.length);
  next.set(source.subarray(0,start));
  next.set(replacement,start);
  next.set(source.subarray(end),start+replacement.length);
  return next;
}

/** The same rounded sample boundary ends the first clip and starts the next. */
export function cut(input:AudioBuffer, start:number, end:number, replacement?:AudioBuffer) {
  if (replacement && replacement.sampleRate!==input.sampleRate) throw Error('Use recordings at the same sample rate.');
  const channels=Math.min(2,Math.max(input.numberOfChannels,replacement?.numberOfChannels??1));
  const from=Math.round(start*input.sampleRate), to=Math.round(end*input.sampleRate);
  const track=(c:number)=>editChannel(input.getChannelData(c%input.numberOfChannels),from,to,
    replacement?.getChannelData(c%replacement.numberOfChannels));
  const first=track(0);
  const result=new AudioBuffer({sampleRate:input.sampleRate,numberOfChannels:channels,length:first.length});
  result.copyToChannel(first,0);
  if(channels===2) result.copyToChannel(track(1),1);
  return result;
}
