import { describe, it, expect } from 'vitest';
import { ideas, ideaBySlug, destination, linkedChoices } from './briefs.ts';
import { ideaSlugs } from '../../kit/idea-routes.ts';
import { parse, to } from '../../kit/router.ts';

describe('Starting points',()=>{
  it('has unique and known routes',()=>{
    expect(ideas).toHaveLength(85);
    expect(ideaSlugs).toEqual(ideas.map(r=>r.slug));
    expect(ideaBySlug('constructor')).toBeUndefined();
  });
  for(const idea of ideas) it(idea.slug+' carries text and file choices without leaving the site',()=>{
    expect(ideaBySlug(idea.slug)).toBe(idea);
    expect(parse(idea.slug).path).toEqual(['ideas',...idea.slug.split('/')]);
    expect(destination(idea)).toMatch(/^[a-z-]+(\/[a-z-]+)?$/);
    const data=linkedChoices(idea,'model','A+B & C','1:1','5','photo-123');
    const route=parse(to(destination(idea),data).slice(2));
    expect(route.query.get('prompt')).toEqual('A+B & C');
    expect(route.query.get(idea.clip?'video':idea.mode==='edit'?'use':idea.mode==='video'?'start':'ref')).toEqual('photo-123');
    expect(linkedChoices(idea,'','','1:1','3','').prompt).toBe(idea.example);
  });
});
