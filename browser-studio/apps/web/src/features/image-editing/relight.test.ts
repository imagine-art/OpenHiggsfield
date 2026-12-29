import { expect,it } from 'vitest';
import { daylight,shade } from './relight.ts';

const relief={w:3,h:1,data:Uint8Array.of(10,40,230)};
const pixels=()=>new Uint8ClampedArray([110,110,110,136,110,110,110,255,110,110,110,0]);
it('keeps source alpha and unselected pixels while mapping measured depth',()=>{
  const rgba=pixels();
  const mask=new Uint8ClampedArray(12); mask[7]=mask[11]=255;
  shade(rgba,3,1,0,relief,undefined,mask);
  expect([...rgba]).toEqual([110,110,110,136,40,40,40,255,110,110,110,0]);
});
it('responds to direction, measured surface slope and lamp colour',()=>{
  const a=pixels(), b=pixels(), flat=pixels();
  shade(a,3,1,0,relief,{...daylight,x:0});
  shade(b,3,1,0,relief,{...daylight,x:100});
  shade(flat,3,1,0,{...relief,data:Uint8Array.of(10,10,10)},{...daylight,x:100});
  expect(a[4]).toBeGreaterThan(b[4]!);
  expect(a[4]).toBeGreaterThan(a[6]!);
  expect(flat[4]).toBeGreaterThan(b[4]!);
  expect(a[3]).toBe(136);
  expect([...a.slice(8)]).toEqual([...pixels().slice(8)]);
});
