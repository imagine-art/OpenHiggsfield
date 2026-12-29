import { expect, it } from 'vitest';
import { LOCAL_MODELS, inputFor, missing, specFrom } from '@openhiggsfield/providers';
import { clipProblem, compatible, referenceLimit, startTransfer, transferProblem, transferPrompt } from './transfer.ts';

const clip={id:'source',blob:new Blob(['frames'],{type:'video/mp4'}),name:'motion.mp4',seconds:12};
const picture={id:'person',blob:new Blob(['subject'],{type:'image/png'}),name:'portrait.png'};

it('supports only the real character transfer workflow locally and requires a person and a reference',()=>{
  const swap=LOCAL_MODELS.find(model=>model.id==='swap')!;
  expect(compatible(swap,'person')).toBe(true);
  expect(compatible(swap,'style')).toBe(false);
  expect(referenceLimit(swap,false)).toBe(1);
  expect(compatible(LOCAL_MODELS.find(model=>model.id==='upscale-video')!,'person')).toBe(false);
  const doc={...startTransfer(false),clip};
  expect(transferProblem(doc,swap)).toMatch(/picture/);
  doc.references=[picture];
  expect(transferProblem({...doc,example:'after-hours'},swap)).toMatch(/person/);
  expect(transferProblem(doc,swap)).toBe('');
  expect(missing({model:swap,prompt:transferPrompt(doc),references:doc.references,video:clip})).toBe('');
});
it('maps model reference order, instructions and real schema limits into the request',async()=>{
  const model=specFrom({id:'video',provider:'fal',name:'Video',maker:'Test',output:'video',about:''},[
    {name:'prompt',kind:'text',required:true},{name:'video_url',kind:'url',required:true},
    {name:'reference_image_urls',kind:'urls',maxItems:35},
  ]);
  expect(referenceLimit(model,false)).toBe(30);
  expect(referenceLimit(model,true)).toBe(10);
  expect(compatible(model,'style')).toBe(true);
  const doc={...startTransfer(true),clip,mode:'model' as const,instruction:'Keep the lamps.',
    references:[{...picture,name:'coat.png'},picture]};
  const prompt=transferPrompt(doc);
  expect(prompt).toContain('Keep the lamps.');
  expect(await inputFor({model,video:clip,prompt,references:doc.references},async media=>media.name!))
    .toEqual({video_url:'motion.mp4',prompt,reference_image_urls:['coat.png','portrait.png']});
});
it('uses separate duration limits and never loses a requested replacement recording',()=>{
  expect(clipProblem(3,false)).toMatch(/4 and 30/);
  expect(clipProblem(4,false)).toBe('');
  expect(clipProblem(30,false)).toBe('');
  expect(clipProblem(31,false)).toMatch(/4 and 30/);
  expect(clipProblem(44,true)).toBe('');
  expect(clipProblem(45,true)).toMatch(/44/);
  expect(transferProblem({...startTransfer(true),clip,sound:'replace'})).toMatch(/recording/);
});
