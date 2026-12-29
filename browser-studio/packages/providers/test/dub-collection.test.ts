import {it, expect, vi} from 'vitest';
import {dub} from '../src/adapters/dubbing.ts';

it('retains a stopped project for a GET-only retry with timed subtitles',async()=>{
  const task=new AbortController();
  const accepted=vi.fn(()=>task.abort());
  const media=new Blob(['clip'],{type:'video/mp4'});
  const post=vi.fn(async()=>Response.json({project_id:'film1',language_ids:['es1']}));
  await expect(dub({key:'fixture',url:'',signal:task.signal,fetch:post,onAccepted:accepted},media,'es')).rejects.toThrow();
  expect(accepted).toHaveBeenCalledWith({id:'film1',language:'es1'});
  expect(post).toHaveBeenCalledTimes(1);
  const subtitles=vi.fn();
  const get=vi.fn<typeof fetch>(async (url,options)=>{
    expect(options?.method??'GET').toBe('GET');
    if (String(url).includes('/language/es1')) return Response.json({status:'completed',target_language:'es',outputs:{
      lossless_audio:'https://storage.googleapis.com/result.flac',subtitles:'https://storage.googleapis.com/result.vtt'
    }});
    expect(options?.headers).toBeUndefined();
    return new Response(String(url));
  });
  const result=await dub({key:'fixture',url:'',fetch:get},media,'es',{resume:{id:'film1',language:'es1'},subtitles});
  expect(await result.text()).toMatch(/result.flac$/);
  expect(subtitles).toHaveBeenCalledOnce();
  expect(get).toHaveBeenCalledTimes(3);
});
it('rejects a denied upload and invalid saved project paths before network access',async()=>{
  const request=vi.fn();
  const context={key:'fixture',url:'',fetch:request,approveTransfer:()=>false};
  await expect(dub(context,new Blob(),'es')).rejects.toThrow('Cancelled');
  await expect(dub(context,new Blob(),'es',{resume:{id:'../bad',language:'es'}})).rejects.toThrow('No dubbing target');
  expect(request).not.toHaveBeenCalled();
});
