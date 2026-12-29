import { restoredFiles } from "@/lib/studio-memory";
import { expect, it } from "vitest";
import { gradeSelection, REGION_LOOKS } from "@/lib/region-grade";

const source = Uint8ClampedArray.of(112,88,201,255, 232,144,144,90, 100,60,120,0);
const mask = Uint8ClampedArray.of(255,255,255,255, 0,0,0,255, 255,255,255,255);

it.each(REGION_LOOKS)("keeps original RGB, untouched pixels and transparency with %s", (look) => {
  const input = source.slice();
  const result = gradeSelection(input,mask,look,100,false)!;
  expect(result.slice(0,3)).not.toEqual(input.slice(0,3));
  expect(result.slice(3)).toEqual(input.slice(3));
  expect(input).toEqual(source);
  const inverted = gradeSelection(input,mask,look,100,true)!;
  expect(inverted.slice(0,4)).toEqual(source.slice(0,4));
  expect(inverted.slice(4,7)).not.toEqual(source.slice(4,7));
  expect(inverted.slice(7)).toEqual(source.slice(7));
});

it("blends partial brush coverage and user strength independently", () => {
  const grey = gradeSelection(source,mask,"Monochrome",100,false)!;
  expect(grey[0]).toBe(grey[1]);
  expect(grey[1]).toBe(grey[2]);
  const soft = mask.slice();
  soft[0] = 128;
  const mixed = gradeSelection(source,soft,"Monochrome",50,false)!;
  expect(mixed[2]).toBe(Math.round(source[2] + (grey[2] - source[2]) * .25));
});

it("declines mismatched, empty and invalid selections", () => {
  expect(() => gradeSelection(source,mask.slice(0,4),"Deepen",90,false)).toThrow("Repaint");
  expect(() => gradeSelection(source,new Uint8ClampedArray(mask.length),"Cooler",50,false)).toThrow("visible");
  expect(() => gradeSelection(source,mask,"Cooler",NaN,true)).toThrow("strength");
});

it("restores painted pairs only for a compatible editor, with their original image and valid strokes", () => {
  const file = (ref: string) => ({ kind:"image", ref:"/api/files/"+ref, preview:"/api/files/"+ref });
  const overlay = { ...file("overlay"), sketch: {mode:"mask", strokes:[{type:"path", points:[[1,1]],size:16,erase:false}]} };
  const slots = { image:file("original"), mask:{...file("mask"),preview:overlay.ref}, sketch:overlay };
  const read = (changes: object, enabled = true) => restoredFiles(JSON.stringify({ slots: {...slots,...changes} }), ["image"],false,enabled);
  expect(read({})?.slots).toEqual(slots);
  expect(read({},false)?.slots).toEqual({image:slots.image});
  for (const changes of [{mask:null},{sketch:null},{image:null},{sketch:{...overlay,sketch:{mode:"mask",strokes:[null]}}},
    {mask:{...slots.mask,ref:"https://example.org/a"}},{mask:{...slots.mask,preview:"/api/files/another"}}]) {
    expect(read(changes)?.slots.mask).toBeUndefined();
    expect(read(changes)?.slots.sketch).toBeUndefined();
  }
});
