import { describe, expect, it } from 'vitest';
import { newProject, newShot } from '@openhiggsfield/studio-core';
import { reviewRows, reviewTotals, reviewRuntime, nextUnreviewed, shotStatus, updateReview } from './review-model.ts';
import { reviewCsv } from './review-export.ts';
describe('Cinema shot review', () => {
  const one = newShot({id:'a', title:'=unsafe', durationSec:4, imageId:'still-a', characterIds:['cast']});
  const two = newShot({id:'b', durationSec:3});
  const film = newProject({shots:[one,two], characters:[{id:'cast',name:'Actor',wardrobe:'Blue',description:''}]});
  it('stores an immutable decision and preserves timing, takes and other shots', () => {
    const marked = updateReview(film,'a','approved','  Good take  ');
    expect(reviewTotals(marked)).toEqual({approved:1,pending:1,changes:0,stale:0});
    expect(reviewRows(marked).map(r=>[r.start,r.end,r.note])).toEqual([[0,4,'Good take'],[4,7,'']]);
    expect(marked.shots[0]?.imageId).toBe('still-a');
    expect(marked.shots[1]).toBe(two);
    expect(shotStatus(film,one)).toBe('pending');
  });
  it('invalidates the decision on take, timing, cast or global look edits', () => {
    const approved = updateReview(film,'a','approved','ok');
    const shot = approved.shots[0]!;
    for (const changed of [{...shot,imageId:'other'},{...shot,durationSec:5},{...shot,action:'changed'}]) {
      expect(shotStatus(approved,changed)).toBe('stale');
    }
    expect(shotStatus({...approved,look:'Night'},shot)).toBe('stale');
    expect(shotStatus({...approved,characters:[{...approved.characters[0]!,wardrobe:'Red'}]},shot)).toBe('stale');
    expect(shotStatus(approved,shot)).toBe('approved');
  });
  it('exports safe CSV, preserves line breaks and does not disclose asset IDs',()=>{
    const marked=updateReview(film,'a','changes','@name, "fix"\nPlease');
    const csv=reviewCsv(marked);
    expect(csv).toContain('"\'=unsafe"');
    expect(csv).toContain('"\'@name, ""fix""\nPlease"');
    expect(csv).not.toContain('still-a');
    expect(csv).toContain('Changes requested');
  });
  it('measures approved runtime and finds the next unapproved shot with wraparound',()=>{
    const marked=updateReview(film,'a','approved','');
    expect(reviewRuntime(marked)).toEqual({seconds:{pending:3,changes:0,approved:4,stale:0},total:7,approvedPercent:57});
    expect(nextUnreviewed(marked,'a')).toBe('b');
    expect(nextUnreviewed(marked,'b')).toBe('b');
    expect(nextUnreviewed(updateReview(marked,'b','approved',''),'b')).toBeUndefined();
  });
  it('handles missing and malformed records, and avoids no-op edits',()=>{
    expect(updateReview(film,'missing','approved','')).toBe(film);
    expect(shotStatus(film,{...one,extras:{cinemaReview:{decision:'approved'}}})).toBe('pending');
    const marked=updateReview(film,'a','approved','some note');
    expect(updateReview(marked,'a','approved','some note')).toBe(marked);
  });
});
