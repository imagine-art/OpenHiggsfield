import { studioDestinations } from './studio-destinations.ts';
import { ideaRoute } from './idea-routes.ts';
import { accessRoute } from './access-routes.ts';
/** Addresses after the # sign, so the app works from any folder on any static host. */
import { useMemo, useSyncExternalStore } from 'react';
const read = () => window.location.hash.replace(/^#\/?/, '');
export interface Route { full: string; path: string[]; query: URLSearchParams }
const destinations = new Map<string, string>([
  ...studioDestinations.map(([slug, route]) => [slug, route] as const),
  ['ai/video/reframe','reframe'], ['ai/image','image/create'], ['ai/video','video/create'], ['assets','library'], ['gallery/all','library'], ['start/imagine','image/create'], ['editing-room','editor'],
  ['ai-image','image'], ['ai-video','video'], ['ai-influencer','influencer'], ['mobile/audio','audio'], ['ai-podcast-generator','audio/dialogue'],
  ['epidemic-sfx-intro','audio/sound'], ['ai-video-translator','audio/translate'],
  ['ai/image/edit','image-editing'], ['ai-influencer-studio','influencer/studio'], ['ai/video/edit','video/edit'],
  ['ai/video/recreate','video/recreate'], ['supercomputer','agent'], ['academy','learn'], ['community/contests','contests'],
  ['community/account','community/cloud'],
  ['shorts-studio-intro','studios/shorts'], ['content-factory','studios/content-factory'],
  ['faceless-studio-intro','studios/faceless'], ['explainer-intro','studios/faceless/explainer'],
  ['apps/image-background-remover','layers/subject'], ['mangaka-intro','studios/comic'], ['short-drama','studios/short-drama'], ['anime-studio','studios/anime'], ['shorts-studio','studios/shorts'], ['faceless-studio','studios/faceless'], ['generate','cinema'], ['marketing-studio','studios/marketing'],
  ['ai-motion-design','motion-design'], ['ai-motion-designer','motion-design'], ['storyboard-generator','storyboard']
]);
export function parse(hash: string): Route {
  const [address = '', search = ''] = hash.split(/\?(.*)/s);
  const query = new URLSearchParams(search);
  const original = /^(?:@|community\/)/.test(address) ? address.replace(/\/+$/, '') : address;
  const cloud = original === 'community/projects' && (query.has('publish') || query.has('cloud')) &&
    !['invite', 'links', 'edit', 'remix'].some(name => query.has(name));
  const path = cloud ? 'community/cloud' : destinations.get(original) ?? accessRoute(original) ?? ideaRoute(original) ?? original;
  return {
    full: path,
    path: path.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return p; } }),
    query
  };
}
export function useRoute(): Route { const hash = useSyncExternalStore((l) => { window.addEventListener('hashchange', l); return () => window.removeEventListener('hashchange', l); }, read); return useMemo(() => parse(hash), [hash]); }
export function to(path: string, query: Record<string, string | undefined> = {}) { const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1]))).toString(); return `#/${path}${q ? `?${q}` : ''}`; }
export const go = (path: string, query?: Record<string, string | undefined>) => { window.location.hash = to(path, query).slice(1); };
export const back = () => { if (window.history.length > 1) window.history.back(); else go(''); };
