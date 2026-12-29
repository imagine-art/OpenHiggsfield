import 'fake-indexeddb/auto';
import { read, type CompoundTag } from 'nbtify';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parse } from '../../kit/router.ts';
import { hostList, hostOf, initial, remember, reopen, revise, type History } from './desk.ts';
import { roblox, sample, schematic } from './blocks.ts';
import { packageArtwork } from './download.ts';
import type { Artwork } from './render.ts';
import { timeline } from './timeline.ts';

describe('editable handoffs',()=>{
  it('resolves each destination, including chat and Studio, without inherited object keys',()=>{
    for(const id of hostList) expect(parse('plugins/'+id).path).toEqual(['plugins',id]);
    expect(parse('connectors/slack').full).toBe('plugins/slack');
    expect(parse('roblox-studio-intro').full).toBe('plugins/roblox');
    expect(hostOf('__proto__')).toBe('photoshop');
  });
  it('reopens the selected file, saved settings and full undo branch',async()=>{
    const loaded:History = {past:[],now:initial,next:[]};
    const picked=revise(loaded,{picture:new Blob(['local picture']),name:'Reference'});
    const edited=revise(picked,{title:'Moonrise',zoom:155,seconds:8});
    const undone=revise(edited,'undo');
    await remember(undone);
    const saved = (await reopen())!;
    expect(saved.now.title).toBe(initial.title);
    const restored=revise(saved,'redo');
    expect(restored.now).toMatchObject({title:'Moonrise',zoom:155,seconds:8});
    expect(await restored.now.picture!.text()).toBe('local picture');
    expect(revise(saved,{title:'Another title'}).next).toHaveLength(0);
  });
  it('round trips a WorldEdit wall and reverses the vertical axis once',async()=>{
    const data=new Uint8ClampedArray([8,10,15,255,207,213,214,255]);
    const tiles=sample(1,2,data,true);
    expect(tiles.colours).toEqual([0x080a0f,0xcfd5d6]);
    const parsed=await read<CompoundTag>(await schematic(tiles));
    expect(parsed.rootName).toBe('Schematic');
    expect(parsed.compression).toBe('gzip');
    expect(Number(parsed.data.Version)).toBe(2);
    expect(Number(parsed.data.Height)).toBe(2);
    expect([...(parsed.data.BlockData as Int8Array)]).toEqual([3,0]);
    expect(Number((parsed.data.Palette as CompoundTag)['minecraft:white_concrete'])).toBe(3);
  });
  it('writes a script-free Studio model with anchored rows at the exact colours and dimensions',()=>{
    const tiles=sample(2,1,new Uint8ClampedArray([10,20,30,255,10,20,30,255]),false);
    const model=roblox(tiles);
    expect(model.match(/class="Part"/g)).toHaveLength(1);
    expect(model).toContain('<X>2</X>');
    expect(model).toContain('<bool name="Anchored">true</bool>');
    expect(model).toContain('>'+0xff0a141e+'</Color3uint8>');
    expect(model).not.toMatch(/script|https?:/i);
  });
  it('sets each still duration, individual tracks, relative paths and alpha for the two timelines',()=>{
    const xml=timeline(['Picture.png','A & B.png'],720,1280,8);
    expect(xml.match(/<track>/g)).toHaveLength(2);
    expect(xml.match(/<out>240<\/out>/g)).toHaveLength(2);
    expect(xml).toContain('<pathurl>A%20%26%20B.png</pathurl>');
    expect(xml).toContain('<name>A &amp; B.png</name>');
    expect(xml).toContain('<alphatype>straight</alphatype>');
  });
  it('packs every referenced layer beside its import script or timeline without inserting title as code',async()=>{
    const canvas = {
      toBlob:(accept:(blob:Blob)=>void)=>accept(new Blob(['pixels'])),
      toDataURL:()=> 'data:image/png;base64,cGl4ZWxz',
    } as unknown as HTMLCanvasElement;
    for(const host of ['after-effects','figma','davinci','premiere-pro'] as const) {
      const art:Artwork={source:{...initial,title:'"</script>\u2028'},host,preview:canvas,width:1280,height:720,fontSize:52,x:20,y:60,
        layers:['Picture','Backing','Caption'].map(name=>({name,canvas}))};
      const [file]=await packageArtwork(art);
      const entries=unzipSync(new Uint8Array(await file.arrayBuffer()));
      for(const layer of art.layers) expect(strFromU8(entries[layer.name+'.png']!)).toBe('pixels');
      const document=strFromU8(entries[host==='figma'?'code.js':host==='after-effects'?'Import.jsx':'Studio.xml']!);
      expect(document).not.toContain('</script>');
      if(host==='figma') expect(document).toContain('figma.createText()');
      else if(host==='after-effects') expect(document).toContain('app.endUndoGroup()');
      else expect(document.match(/<clipitem /g)).toHaveLength(3);
    }
  });
});
