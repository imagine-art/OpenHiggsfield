import {APPS,fillPrompt} from '@openhiggsfield/catalog';
import type {ModelSpec} from '@openhiggsfield/contracts';
import {mediaConflict,wan} from '@openhiggsfield/providers';
import {expect,it} from 'vitest';
import type {Media} from '../../kit/media.ts';
import {fitsApp,appFiles} from './inputs.ts';
import {recipes,resolveApp} from './recipes.ts';

it('keeps original tools discoverable with distinct draft and result histories',()=>{
  const all=[...APPS,...recipes];
  expect(APPS.length).toBeGreaterThanOrEqual(49);
  expect(recipes.length).toBeGreaterThanOrEqual(86);
  expect(new Set(all.map(a=>a.id)).size).toBe(all.length);
  for(const app of all)expect(resolveApp(app.id)).toBe(app);
  expect(resolveApp('not-a-tool')).toBeUndefined();
});

it.each(recipes)('builds ordered files and a complete prompt for $id',app=>{
  const slots:ModelSpec['slots']={};
  const pictures=app.inputs.filter(i=>i.type==='image');
  if(pictures.some(i=>i.id==='end')){
    slots.start={accept:'image',key:'first',max:1,list:false,required:true};
    slots.end={accept:'image',key:'last',max:1,list:false,required:true};
  }else if(pictures.length)slots.references={accept:'image',key:'photos',max:pictures.length,list:true,required:true};
  if(app.inputs.some(i=>i.type==='video'))slots.video={accept:'video',key:'clip',max:1,list:false,required:true};
  const model={...wan,slots,id:app.id,name:app.name,output:app.output};
  const values=Object.fromEntries(app.inputs.filter(i=>i.initial).map(i=>[i.id,i.initial!]));
  const text=fillPrompt(app.prompt,values);
  expect(text.length).toBeGreaterThan(12);
  expect(text).not.toMatch(/\{\w+\}/);
  for(const i of app.inputs.filter(i=>i.initial)) {
    expect(text).toContain(i.initial);
    expect(fillPrompt(app.prompt,{...values,[i.id]:'alternative'})).toContain('alternative');
  }
  const media:Record<string,Media>={};
  for(const i of app.inputs)if(i.type==='image'||i.type==='video'){
    media[i.id]={name:i.id,url:'blob:file',kind:i.type,blob:new Blob([i.id])};
  }
  expect(fitsApp(app,model)).toBe(true);
  expect(fitsApp(app,{...model,slots:{}})).toBe(false);
  const files=appFiles(app,model,media);
  expect(mediaConflict(model,files)).toBe('');
  expect([files.start,files.end,...files.references??[]].filter(Boolean).map(f=>f!.name)).toEqual(pictures.map(i=>i.id));
  expect(files.video?.name).toBe(media.video?.name);
});

it('prevents generic prompts from being dropped by a cutout-only source',()=>{
  const slots:ModelSpec['slots']={start:{accept:'image',key:'image',max:1,list:false,required:true}};
  const model:ModelSpec={...wan,output:'image',id:'cutout',name:'Cutout',promptKey:undefined,slots};
  expect(fitsApp(resolveApp('ai-headshot-generator')!,model)).toBe(false);
  expect(fitsApp(resolveApp('image-background-remover')!,model)).toBe(true);
  expect(fitsApp(resolveApp('image-background-remover')!,{...model,id:'paint',name:'Paint',promptKey:'text'})).toBe(false);
});

it('fills a separate start and reference slot without changing role order',()=>{
  const tools=resolveApp('outfit-swap')!;
  const photo=(name:string):Media=>({kind:'image',name,blob:new Blob([name]),url:'blob:test'});
  const start={accept:'image',key:'first',max:1,list:false,required:true} as const;
  const references={...start,key:'other'};
  const model:ModelSpec={...wan,output:'image',slots:{start,references}};
  expect(fitsApp(tools,model)).toBe(true);
  expect(fitsApp(resolveApp('ai-headshot-generator')!,model)).toBe(false);
  expect(fitsApp(resolveApp('ai-stylist')!,model)).toBe(false);
  const media={photo:photo('subject'),clothes:photo('garment')};
  const files=appFiles(tools,model,media);
  expect(files.start?.name).toBe('subject');
  expect(files.references?.map(i=>i.name)).toEqual(['garment']);
  expect(mediaConflict(model,files)).toBe('');
});

it('fills the required reference before an optional starting frame',()=>{
  const tool=resolveApp('ai-headshot-generator')!;
  const start={accept:'image',key:'first',max:1,list:false,required:false} as const;
  const references={...start,key:'picture',required:true};
  const model:ModelSpec={...wan,output:'image',slots:{start,references}};
  const photo:Media={kind:'image',name:'subject',blob:new Blob(['subject']),url:'blob:test'};
  expect(fitsApp(tool,model)).toBe(true);
  const files=appFiles(tool,model,{photo});
  expect(files.start).toBeUndefined();
  expect(files.references?.[0]?.name).toBe('subject');
  expect(fitsApp(resolveApp('transitions')!,{...model,output:'video',slots:{start,references,end:{...start,key:'last'}}})).toBe(false);
});
