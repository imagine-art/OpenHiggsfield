import { launcher } from '../../kit/launcher.ts';

export function localEndpoint(plugin:'slack'|'blender') {
  if (launcher || !['localhost','127.0.0.1'].includes(location.hostname) || location.protocol!=='http:') return;
  if (!import.meta.env.DEV && !['/','/index.html'].includes(location.pathname)) return;
  return (import.meta.env.DEV ? 'http://127.0.0.1:'+(import.meta.env.VITE_HELPER_PORT || '4747') : location.origin) + '/api/plugins/'+plugin;
}
