import {expect,it} from 'vitest';
import {pickColor,removeColor,sequence} from './key-color.ts';
it('keys only the selected backdrop, feathers the edge and preserves existing transparency',()=>{
  const bytes=Uint8ClampedArray.of(0,255,0,255, 25,255,0,200, 255,0,0,170);
  expect(pickColor({width:3,height:1,data:bytes} as ImageData,1,0)).toBe('#19ff00');
  expect(removeColor(bytes,'#00ff00',15)).toBe(1);
  expect([...bytes]).toEqual([0,255,0,0, 25,255,0,100, 255,0,0,170]);
  expect(()=>removeColor(bytes,'#bad',10)).toThrow();
  expect(()=>removeColor(bytes,'#000000',NaN)).toThrow();
});
it('limits an export to a valid range of local frames',()=>{
  expect(sequence(100,10,4)).toHaveLength(32);
  expect(sequence(4.4,4,1)).toEqual([4,4.125,4.25,4.375]);
  expect(()=>sequence(4,4,1)).toThrow();
  expect(()=>sequence(4,0,5)).toThrow();
});
