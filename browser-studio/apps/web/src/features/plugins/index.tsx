import { lazy } from 'react';
import type { PageProps } from '../../features.ts';
import { pluginLinks } from '../../kit/plugin-links.ts';

const Design = lazy(() => import('./design.tsx'));
const Transfer = lazy(() => import('./transfer.tsx'));

export default function Plugins({ path, query }: PageProps) {
  const host = pluginLinks.find(item => item.id === path[0]);
  // Existing host bookmarks and the Slack and Roblox aliases open the shared artwork.
  if (host && (path.length === 1 || (path.length === 2 && path[1] === 'design'))) {
    return <Design host={host.id} incoming={query.get('use') || undefined} />;
  }
  return <Transfer path={path} query={query} />;
}
