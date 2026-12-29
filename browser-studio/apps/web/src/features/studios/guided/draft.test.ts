// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { STUDIOS } from '@openhiggsfield/catalog';
import { asset } from '@openhiggsfield/studio-core';
import { deleteDraft, extractPage, fitFootage, fitVoice, listDrafts, loadDraft, readPage, scene, scriptScenes, secondsOf, starter, storeDraft } from './draft.ts';
import { timeline } from './timeline.ts';

const studio = (id:string) => STUDIOS.find(s=>s.id===id)!;
describe('guided movies',()=>{
  it('preserves each timed line, including silence, and refuses overlapping lines',()=>{
    const raw='WEBVTT\n\n00:00:00.200 --> 00:00:01.000\nFirst\n\n00:00:01.500 --> 00:00:02.000\nSecond\n';
    const scenes=scriptScenes(raw);
    expect(scenes.map(s=>s.seconds)).toEqual([.2,.8,.5,.5]);
    expect(scenes.map(s=>s.text)).toEqual(['','First','','Second']);
    expect(()=>scriptScenes(raw.replace('01.500','00.800'))).toThrow(/overlap/);
    expect(secondsOf(fitVoice(scenes,4.345))).toBe(4.345);
    expect(()=>fitVoice([{...scene('A',1),file:{kind:'video',blob:new Blob(),name:'A',seconds:1}}],3)).toThrow(/clips/);
  });
  it('reads product details as plain text and leaves scripts, images and navigation inert',async()=>{
    const page=extractPage('<meta property="og:title" content="A &amp; B"><meta name="description" content="Tea for two"><nav><p>Ignore</p></nav><main><p>Green tea <b>from the hills.</b></p></main><script>throw 123</script>');
    expect(page).toEqual({topic:'A & B',promise:'Tea for two',script:'A & B\nGreen tea from the hills.'});
    await expect(readPage('data:text/html,hello',new AbortController().signal)).rejects.toThrow(/web address/);
  });
  it('links pictures, captions and full audio to the real edit and frees temporary media',async()=>{
    const d=starter(studio('shorts'));
    const blob=new Blob(['image']);
    d.scenes=scriptScenes('One.\nTwo.').map(s=>({...s,file:{blob,name:'img',kind:'image',seconds:0}}));
    d.narration={blob:new Blob(['voice']),name:'Voice',kind:'audio',seconds:4};
    d.music={blob:new Blob(['music']),name:'Sound',kind:'audio',seconds:12};
    d.volume=30;
    d.style='yellow';
    const {edit,release}=await timeline(d,new AbortController().signal);
    expect(edit.clips.map(s=>s.start)).toEqual([0,2]);
    expect(edit.clips[0]!.assetId).toEqual(edit.clips[1]!.assetId);
    expect(await asset(edit.clips[0]!.assetId)).toBe(blob);
    expect(edit.captions?.[1]).toMatchObject({start:2,length:2,text:'Two.',shotId:edit.clips[1]!.id});
    expect(edit.sounds.map(s=>[s.length,s.volume])).toEqual([[4,1],[4,.3]]);
    expect(edit.captionStyle).toBe('yellow');
    release();
    d.narration.seconds=5;
    await expect(timeline(d,new AbortController().signal)).rejects.toThrow(/Fit to narration/);
  });
  it('cuts one continuous source across a script without repeating the opening audio',async()=>{
    const d=starter(studio('shorts'));
    d.scenes=fitFootage([scene('Step one',1),scene('Step two',3)],{blob:new Blob(['clip']),kind:'video',name:'Speech',seconds:8});
    const {edit,release}=await timeline(d,new AbortController().signal);
    expect(edit.clips.map(c=>[c.from,c.start,c.length,c.full,c.volume])).toEqual([[0,0,2,8,1],[2,2,6,8,1]]);
    release();
  });
  it('retains duration, selection, group, edits and independent saved variants',async()=>{
    const d=starter(studio('faceless'),'explainer',{topic:'Distant stars'});
    d.group='Night';d.selected=2;d.position=8;
    expect(secondsOf(d.scenes)).toBe(30);
    await storeDraft(d);
    const alt={...d,id:d.id+'b',name:'B'};
    await storeDraft(alt);
    expect(await loadDraft(d.id,'faceless')).toEqual(d);
    expect((await listDrafts('faceless')).length).toBe(2);
    await deleteDraft((await listDrafts('faceless')).find(s=>s.id===alt.id)!);
    await expect(loadDraft(alt.id,'faceless')).rejects.toThrow(/missing/);
    expect((await listDrafts('faceless')).map(x=>x.name)).toEqual(['Distant stars']);
  });
});
