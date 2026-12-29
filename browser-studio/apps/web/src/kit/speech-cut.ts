import toWav from 'audiobuffer-to-wav';

export async function decodeSpeech(blob: Blob, sampleRate = 48000) {
  try {
    return await new OfflineAudioContext(2,1,sampleRate).decodeAudioData(await blob.arrayBuffer());
  } catch { throw Error('No readable audio. Choose a recording that plays here, such as WAV or MP3.'); }
}

/** Round once on the decoded sample clock. Permit only sub-frame codec
 * padding at the tail. Never send the unrelated part of a private recording. */
export function cutBounds(buffer: Pick<AudioBuffer,'sampleRate'|'length'>, start: number, seconds: number) {
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(seconds) || seconds <= 0)
    throw Error('Choose a valid start time and duration.');
  const offset = Math.round(start * buffer.sampleRate);
  const count = Math.round(seconds * buffer.sampleRate);
  if (!count || offset >= buffer.length || offset + count > buffer.length + Math.round(buffer.sampleRate * .02))
    throw Error('The recording is too short. Move the start earlier or shorten the shot.');
  return { offset, count };
}

export async function speechCut(source: Blob, start: number, seconds: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const sound = await decodeSpeech(source);
  signal.throwIfAborted();
  const {offset,count} = cutBounds(sound,start,seconds);
  const cut = new AudioBuffer({numberOfChannels:Math.min(2,sound.numberOfChannels),length:count,sampleRate:sound.sampleRate});
  let audible = false;
  for (let c=0;c<cut.numberOfChannels;c++) {
    const samples = sound.getChannelData(c).subarray(offset,offset+count);
    audible ||= samples.some(value => Math.abs(value) > .0001);
    cut.copyToChannel(samples, c);
  }
  if (!audible) throw Error('The selected part is silent. Choose a section with clear speech.');
  return new Blob([toWav(cut)],{type:'audio/wav'});
}
