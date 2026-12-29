import { it, expect } from 'vitest';
import { applyLook, looks } from './looks.ts';
import { momentAt } from '@openhiggsfield/studio-core';

it('has independent, editable stacks',()=>{
  expect(looks).toHaveLength(33);
  expect(new Set(looks.map(x=>x.id)).size).toBe(33);
  expect(new Set(looks.map(x=>JSON.stringify(x.steps))).size).toBe(33);
  expect(()=>applyLook(looks[0]!,0,50)).toThrow();
  expect(()=>applyLook(looks[0]!,1,NaN)).toThrow();
});
for(const look of looks)it(look.title+' respects intensity, full clip time and edit isolation',()=>{
  const set=applyLook(look,3.5,100), reduced=applyLook(look,3.5,50);
  expect(set.length).toBeGreaterThanOrEqual(3);
  for (const [i,m] of set.entries()){
    expect(Math.abs(m.strength)).toBeLessThanOrEqual(100);
    expect(m.id).not.toBe(reduced[i]!.id);
    expect(momentAt(m,1.75)!.power).toBeCloseTo(momentAt(reduced[i]!,1.75)!.power*2);
    expect(momentAt(m,3.5)).toBeUndefined();
  }
});
