import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createFile, MP4BoxBuffer } from 'mp4box';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { passthrough,signedOffsets } from '../src/dub-mux.ts';

function samples(data:ArrayBuffer) {
  const mp4=createFile(false);
  mp4.appendBuffer(MP4BoxBuffer.fromArrayBuffer(data,0),true);mp4.flush();
  const track=mp4.getInfo().videoTracks[0]!;
  const video=mp4.getTrackSamplesInfo(track.id);
  const start=Math.min(...video.map(s=>s.cts));
  return video.map(s=>({time:(s.cts-start)/track.timescale,data:Buffer.from(data,s.offset,s.size)}));
}

it('keeps every original video packet and presentation time on a dub',()=>{
  const data=Uint8Array.from(readFileSync(new URL('../../../apps/web/public/reel/after-hours.mp4',import.meta.url))).buffer;
  const source=passthrough(data)!;
  expect(source.seconds).toBeCloseTo(4);
  const target=new ArrayBufferTarget();
  const mux=new Muxer({video:source.video,target,fastStart:'in-memory'});
  const reordered=source.copy(mux);
  mux.finalize();
  if(reordered)signedOffsets(target.buffer);
  const original=samples(data),result=samples(target.buffer);
  expect(result.length).toBe(original.length);
  for (const [i,sample] of original.entries()) {
    expect(sample.data.equals(result[i]!.data)).toBe(true);
    expect(sample.time).toBeCloseTo(result[i]!.time,4);
  }
});
