import {describe,it,expect} from "vitest";
import {contents, filterNotes, noteBySlug, notes, topics} from "@/components/journal/notes";

describe("Studio journal",()=>{
  it("supports clear, mixed case and multiple search terms",()=>{
    expect(filterNotes(contents,"","  ")).toEqual(contents);
    expect(filterNotes(contents,"Image","motionless trombone")).toEqual([]);
    expect(filterNotes(contents,"Video","READABLE motion").map(n=>n.slug)).toContain("motion-cues");
    expect(topics.flatMap(t=>filterNotes(contents,t,""))).toHaveLength(40);
    expect(noteBySlug("__proto__")).toBeUndefined();
  });
  it("keeps the exercises individually addressable and linked to a studio",()=>{
    expect(new Set(notes.map(n=>n.slug)).size).toEqual(40);
    for(const item of notes){
      expect(noteBySlug(item.slug)).toEqual(item);
      expect(item.href).toMatch(/^\/[a-z0-9.-]+$/);
      expect(item.steps.length).toBeGreaterThan(65);
      expect(item.review.length).toBeGreaterThan(50);
      expect(item.why.length).toBeGreaterThan(65);
    }
  });
});
