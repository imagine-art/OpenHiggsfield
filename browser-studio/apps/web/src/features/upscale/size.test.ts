import { expect,it } from 'vitest';
import { LOCAL_MODELS } from '@openhiggsfield/providers';
import { canEnlarge, dimensions, projected, resizeLimit } from './size.ts';

it('previews exact dimensions and refuses oversized allocations before rendering',()=>{
  const small={width:640,height:360};
  expect(dimensions(projected(small,2))).toBe('1280 × 720');
  expect(resizeLimit('video',projected(small,4))).toBe('');
  expect(resizeLimit('video',projected({width:1920,height:1080},4))).toMatch(/smaller clip/);
  expect(resizeLimit('image',projected({width:2000,height:2000},4))).toMatch(/smaller picture/);
});
it('selects only a matching one-input workflow and hides URL-only video providers',()=>{
  const local=LOCAL_MODELS.filter(m=>canEnlarge(m,'video'));
  expect(local.map(m=>m.id)).toEqual(['upscale-video']);
  expect(LOCAL_MODELS.filter(m=>canEnlarge(m,'image')).map(m=>m.id)).toEqual(['upscale']);
  expect(canEnlarge({...local[0]!,provider:'openrouter',id:'black-forest-labs/flux-video-upscale'},'video')).toBe(false);
  expect(canEnlarge({...local[0]!,provider:'fal',slots:{},partial:true},'video')).toBe(true);
  expect(canEnlarge({...local[0]!,provider:'fal',slots:{},partial:false},'video')).toBe(false);
});
