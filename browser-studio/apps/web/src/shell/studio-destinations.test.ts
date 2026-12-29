// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { featureById } from '../features.ts';
import { parse } from '../kit/router.ts';
import { studioDestinations, studioTools } from '../kit/studio-destinations.ts';
import { menus } from './menus.ts';

it('opens each studio shortcut in its workspace and keeps nested addresses intact', () => {
  const links = menus.more!().columns.flatMap(section => section.links.map(tool => tool.href));
  for (const [slug, target] of studioDestinations) {
    const route = parse(slug + '?url=https://example.org/tea?size=large&format=portrait');
    expect(route.full).toBe(target);
    expect(featureById(route.path[0]!)).toBeDefined();
    expect(route.query.get('url')).toBe('https://example.org/tea?size=large');
    expect(route.query.get('format')).toBe('portrait');
    expect(links).toContain('#/' + slug);
  }
  expect(new Set(studioTools.map(entry => entry.href)).size).toEqual(studioTools.length);
});

it('routes the main menus into the local tools and sample browser', () => {
  const links = Object.values(menus).flatMap(create => {
    const { cards, columns } = create();
    return [...cards, ...columns.flatMap(section => section.links)].map(item => item.href);
  });
  for (const href of ['#/community/examples', '#/video/edit', '#/influencer', '#/reframe']) {
    expect(links).toContain(href);
  }
  for (const href of ['#/community/originals', '#/ai/video/edit', '#/ai-influencer', '#/ai/video/reframe', '#/pricing']) {
    expect(links).not.toContain(href);
  }
});
