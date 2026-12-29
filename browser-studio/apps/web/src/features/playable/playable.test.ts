import 'fake-indexeddb/auto';
import { runInNewContext } from 'node:vm';
import { strFromU8, unzipSync } from 'fflate';
import { expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createRoomHub, type RoomReply } from '../../kit/room-access.ts';
import { choices, edit, example, keep, openDraft, problem, readProject, remove, saveDraft, start, suggestion, versions, type Project } from './project.ts';
import { downloadPackage, editable, fromFile, packageDesign } from './package.ts';

it('saves full drafts, supports undo and redo and restores separate snapshots', async () => {
  const p = {...example('games'),title:'Signal',icon:'data:image/png;base64,aW1n',seconds:32,players:2 as const};
  const draft = edit(start(p),{...p,title:'Round two'});
  const undone = edit(draft,'undo');
  expect(undone.now).toEqual(p);
  expect(edit(undone,'redo').now).toEqual(draft.now);
  expect(edit(undone,p).after).toHaveLength(0);
  await saveDraft(p);
  const [saved] = await keep(p);
  await saveDraft(draft.now);
  expect(await openDraft('games')).toEqual(draft.now);
  expect((await versions('games'))[0]?.project).toEqual(p);
  expect(await remove('games',saved!.id)).toHaveLength(0);
  expect(await openDraft('apps')).toEqual(example('apps'));
  expect(fromFile(await editable(p).text())).toEqual(p);
});

it('keeps prompts and unused destinations out of the executable, and rejects bad assets and wrong template types',async()=>{
  const p = {...example('games'),brief:'Private text',destination:'https://example.org/private',title:'</script><img onerror=x>'};
  const {html} = packageDesign(p);
  expect(html).not.toContain('Private text');
  expect(html).not.toContain('example.org');
  expect(html).not.toContain('</script><img');
  expect(html.match(/<script/g)).toHaveLength(2);
  expect(html).toContain('Copyright (c) 2026 ReyBits');
  const files = unzipSync(new Uint8Array(await downloadPackage(p,true).arrayBuffer()));
  expect(Object.keys(files)).toEqual(['index.html']);
  expect(strFromU8(files['index.html']!)).toEqual(html);
  expect(()=>readProject({...p,icon:'data:image/svg+xml;base64,abcd'})).toThrow();
  expect(()=>readProject({...p,template:'cards'})).toThrow();
  expect(()=>readProject({...p,network:'constructor'})).toThrow();
  expect(problem({...example('apps','cards'), items:'Apple'})).toBeTruthy();
});

it('only accepts valid text-model settings, preserving attachments and routing',()=>{
  const p = {...example('ads'),destination:'https://example.org',backdrop:'data:image/png;base64,eA=='};
  const design = suggestion(p,JSON.stringify({seconds:30,destination:'https://bad.example',backdrop:'',mode:'apps'}));
  expect(design).toEqual({...p,seconds:30});
  expect(()=>suggestion(p,'{"seconds":-20}')).toThrow();
  expect(()=>suggestion(p,'{"title":"x","network":"wrong","template":"__proto__"}')).toThrow();
});

it('enforces ad size and destination rules and embeds just the selected bridge',()=>{
  const p = {...example('ads'),network:'mraid' as const};
  for (const destination of ['javascript:alert(1)','http://site.test','https://user:p@site.test','//example.org']) {
    expect(()=>downloadPackage({...p,destination})).toThrow();
  }
  const m = packageDesign({...p,destination:'https://example.org'});
  expect(m.error).toBe('');
  expect(m.limit).toBe(5000000);
  expect(m.html).toContain('mraid.open');
  expect(m.html).not.toContain('window.open');
  const meta = {...p,network:'meta' as const,destination:'https://private.test'};
  expect(packageDesign(meta).html).toContain('FbPlayableAd.onCTAClick()');
  expect(packageDesign(meta).html).not.toMatch(/window\.open|private\.test|mraid\.open/);
  expect(()=>downloadPackage(meta,true)).toThrow();
  expect(()=>downloadPackage({...meta,icon:'data:image/png;base64,'+'AAAA'.repeat(500000)})).toThrow(/large/);
});

// Exercise the actual JS in the downloaded page without a browser, server or model.
function player(p: Project, injection = {}) {
  const {html} = packageDesign(p);
  const design = html.match(/id="design">([\s\S]*?)<\/script>/)![1];
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]!;
  const labels:string[] = [];
  const ctx = new Proxy({ fillText:(s:string)=>labels.push(s) },{get:(o,k)=>Reflect.get(o,k)??(()=>{})});
  const events: Record<string,Function> = {};
  const canvas = {width:720,height:1280,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:720,height:1280}),
    addEventListener:(name:string,handler:Function)=>{ events[name]=handler; }};
  let next: ((t:number)=>void)|undefined, now = 0;
  runInNewContext(script,{
    document:{getElementById:()=>({textContent:design}),querySelector:()=>canvas,addEventListener:()=>{}},
    performance:{now:()=>now},Image:class {},requestAnimationFrame:(callback:typeof next)=>{next=callback;},
    cancelAnimationFrame:()=>{next=undefined;}, ...injection,
  });
  function frame(x?:number,y?:number) {
    if (x!==undefined) events.pointerdown!({clientX:x,clientY:y,preventDefault:()=>{}});
    labels.length = 0;
    next?.(now+=50);
    return [...labels];
  }
  return frame;
}

it('plays every game, reaches the end, restarts and responds to each app',()=>{
  for (const template of choices('games')) {
    const p = {...example('games',template),seconds:10};
    const frame = player(p);
    expect(frame()).toContain('Start');
    expect(frame(360,910)).toContain(p.title);
    for(let i=0;i<230;i++) frame();
    expect(frame()).toContain('Play again');
    expect(frame(360,995)).toContain('Start');
  }
  expect(player(example('apps','list'))(250,450)).toContain('Reset   1 / 5');
  expect(player(example('apps','cards'))(360,650)).toContain('Limón');
  expect(player(example('apps','draw'))(360,920)).not.toContain('Ready?');
});

it('waits for a viewable host, pauses and requires an intentional end-card tap',()=>{
  const events: Record<string,Function> = {};
  const mraid = {open:vi.fn(),getState:()=>'loading',isViewable:()=>false,addEventListener:(name:string,fn:Function)=>{ events[name]=fn; }};
  const frame = player({...example('ads'),network:'mraid',destination:'https://example.org',seconds:10},{mraid});
  expect(frame()).toEqual([]);
  events.ready!();
  expect(frame()).toEqual([]);
  events.viewableChange!(true);
  expect(frame()).toContain('Start');
  frame(360,910);
  frame(360,720);
  events.viewableChange!(false);
  for (let i=0;i<230;i++) frame();
  events.viewableChange!(true);
  expect(frame()).not.toContain('Play again');
  for (let i=0;i<230;i++) frame();
  expect(mraid.open).not.toHaveBeenCalled();
  frame(360,840);
  expect(mraid.open).toHaveBeenCalledWith('https://example.org');
});

it('shares a game only after approval and blocks new scores after revocation',()=>{
  const hub = createRoomHub();
  const requests:RoomReply[] = [], received:RoomReply[] = [];
  const host = hub.connect(message=>requests.push(message));
  const guest = hub.connect(message=>received.push(message));
  const doc = new Y.Doc();
  doc.getMap('game').set('design',example('games'));
  const invite = {event:'open',kind:'playable',code:'host-'+crypto.randomUUID(),name:'Guest'} as const;
  host({...invite,name:'Host',initial:Y.encodeStateAsUpdate(doc)});
  guest(invite);
  expect(received.some(m=>m.event==='patch')).toBe(false);
  const id = received.find(m=>m.event==='roster')!.self;
  host({event:'access',id,grant:'editor'});
  const replica = new Y.Doc();
  Y.applyUpdate(replica,received.find(m=>m.event==='patch')!.data);
  expect(replica.getMap('game').get('design')).toEqual(example('games'));
  replica.getMap('results').set('player',{name:'Guest',score:5,won:true});
  guest({event:'patch',data:Y.encodeStateAsUpdate(replica)});
  host({event:'access',id,grant:'remove'});
  guest({event:'patch',data:Y.encodeStateAsUpdate(replica)});
  expect(requests.filter(m=>m.event==='patch')).toHaveLength(1);
  expect(received.at(-1)?.event).toBe('closed');
});
