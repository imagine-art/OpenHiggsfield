/** Keep encoded AVC samples intact on soundtrack replacement. MP4Box.js
 * supplies the original clock and byte ranges, mp4-muxer writes the tracks.
 * Fall back to the studio exporter for edit lists, transforms and other codecs. */
import { createFile, MultiBufferStream, MP4BoxBuffer } from 'mp4box';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { convert } from './convert.ts';

export function passthrough(bytes:ArrayBuffer) {
  if (bytes.byteLength<12 || new DataView(bytes).getUint32(4)!==0x66747970) return;
  const mp4 = createFile(false);
  mp4.appendBuffer(MP4BoxBuffer.fromArrayBuffer(bytes,0),true);
  mp4.flush();
  const track = mp4.getInfo().videoTracks[0];
  if (!track?.video || !/^avc1\./.test(track.codec) || !track.timescale ||
    track.matrix[0]!==65536 || track.matrix[4]!==65536 || track.matrix[1] || track.matrix[3]) return;
  const samples = mp4.getTrackSamplesInfo(track.id);
  const first=samples[0];
  const avc = mp4.getBox('avcC');
  if (!avc || !first?.is_sync || !samples.length || samples.some(s =>
    s.description_index!==first.description_index || !s.size || s.offset<0 || s.offset+s.size>bytes.byteLength)) return;
  const zero=samples.reduce((n,s)=>Math.min(n,s.cts),Infinity);
  if (track.edits?.length && (track.edits.length!==1 || track.edits[0]!.media_time!==zero)) return;
  const seconds=samples.reduce((end,s)=>Math.max(end,s.cts+s.duration),0)/track.timescale-zero/track.timescale;
  if (track.movie_timescale && Math.abs(track.movie_duration/track.movie_timescale-seconds)>.05) return;
  const config=new MultiBufferStream();
  avc.write(config);
  const meta={decoderConfig:{codec:track.codec,codedWidth:track.video.width,codedHeight:track.video.height,description:config.buffer.slice(8)}};
  const micros=(t:number)=>Math.round(t*1e6/track.timescale);
  return {
    video:{codec:'avc' as const, width:track.video.width,height:track.video.height},
    seconds,
    copy(mux:Muxer<ArrayBufferTarget>) {
      let negative=false;
      for (const sample of samples) {
        const presentation=micros(sample.cts-zero);
        const offset=presentation-micros(sample.dts-first.dts);
        negative ||= offset<0;
        mux.addVideoChunkRaw(new Uint8Array(bytes,sample.offset,sample.size),sample.is_sync?'key':'delta',
          presentation,micros(sample.duration),sample===first?meta:undefined,offset);
      }
      return negative;
    }
  };
}

// mp4-muxer 5 writes two's complement offsets but labels ctts unsigned.
// Select ISO signed offsets for reordered frames without moving either track.
export function signedOffsets(data:ArrayBuffer) {
  const file = createFile(false);
  file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(data,0),true);
  file.flush();
  const box=file.getBox('ctts');
  if (!box || box.start===undefined) throw Error('Could not preserve the original frame timing.');
  new DataView(data).setUint8(box.start+8,1);
}

async function remux(clip:Blob,sound:AudioBuffer,signal:AbortSignal,tell:(s:string)=>void) {
  if (typeof AudioEncoder==='undefined' || !clip.type.includes('mp4') || sound.numberOfChannels>2) return;
  const original=passthrough(await clip.arrayBuffer());
  if (!original) return;
  signal.throwIfAborted();
  const {sampleRate,numberOfChannels}=sound;
  const opus = Boolean(document.createElement('audio').canPlayType('audio/mp4; codecs="opus"'));
  const choices = opus ? ['opus','mp4a.40.2'] : ['mp4a.40.2'];
  for (const codec of choices) {
    const config={codec,sampleRate,numberOfChannels,bitrate:160000};
    if (!(await AudioEncoder.isConfigSupported(config).catch(()=>null))?.supported) continue;
    tell('Keeping the original video frames');
    const target=new ArrayBufferTarget();
    const mux=new Muxer({target,fastStart:'in-memory',video:original.video,
      audio:{codec:codec==='opus'?'opus':'aac',numberOfChannels,sampleRate}});
    const negative=original.copy(mux);
    let error:unknown;
    const encoder=new AudioEncoder({output:(chunk,meta)=>mux.addAudioChunk(chunk,meta),error:e=>{error=e;}});
    try {
      encoder.configure(config);
      const total=Math.round(original.seconds*sampleRate);
      for(let at=0;at<total;at+=4096) {
        signal.throwIfAborted();
        if (error) throw error;
        const frames=Math.min(4096,total-at);
        const data=new Float32Array(frames*numberOfChannels);
        for(let c=0;c<numberOfChannels;c++) data.set(sound.getChannelData(c).subarray(at,at+frames),c*frames);
        const chunk=new AudioData({timestamp:Math.round(at*1e6/sampleRate),numberOfFrames:frames,
          numberOfChannels,sampleRate,data,format:'f32-planar'});
        try { encoder.encode(chunk); } finally { chunk.close(); }
        if(encoder.encodeQueueSize>=12) {
          tell('Saving sound · '+ Math.round(at*100/total)+'%');
          while(encoder.encodeQueueSize>=12 && !error) {
            signal.throwIfAborted();
            await new Promise(resolve=>setTimeout(resolve,5));
          }
        }
      }
      await encoder.flush();
      if(error) throw error;
      signal.throwIfAborted();
      mux.finalize();
      if(negative) signedOffsets(target.buffer);
      return new Blob([target.buffer],{type:'video/mp4'});
    } finally { if(encoder.state!=='closed')encoder.close(); }
  }
}

export async function dubMux(clip:Blob,voice:Blob,signal:AbortSignal,tell:(s:string)=>void) {
  signal.throwIfAborted();
  tell('Reading the replacement track');
  const sound=await new OfflineAudioContext(2,1,48000).decodeAudioData(await voice.arrayBuffer())
    .catch(()=>{throw Error('The sound could not be read. Choose a WAV or MP3 recording.');});
  try {
    const file=await remux(clip,sound,signal,tell);
    if (file) return file;
  } catch { signal.throwIfAborted(); }
  return convert(clip,'dub',signal,tell,voice);
}
