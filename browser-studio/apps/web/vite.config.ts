import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import studio from '../../vendor/freecut/patches/studio.mjs';
import timing from '../../vendor/freecut/patches/timing.mjs';
import offline from '../../vendor/freecut/patches/offline.mjs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Optional cross-device sharing and article imports. Allow only explicit origins,
// never wildcard hosts or arbitrary policy directives from configuration.
const configured = [...(process.env.VITE_STUDIO_ORIGINS ?? '').split(','), process.env.VITE_COMMUNITY_URL ?? ''].map(value => value.trim()).filter(Boolean).map(value => {
  const url = new URL(value);
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || !/^[\w.-]+$/.test(url.hostname) || url.origin !== value.replace(/\/$/, ''))
    throw Error('Use HTTPS origins for team servers or HTTP on this computer.');
  return url.origin;
});

// An operator may enable one community server. Never insert a raw setting into the policy.
const community = (() => {
  const raw = process.env.STUDIO_COMMUNITY_ORIGIN?.trim();
  if (!raw) return '';
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      url.hostname.includes('*') || url.pathname !== '/') throw Error('Set STUDIO_COMMUNITY_ORIGIN to a single HTTPS origin.');
  return url.origin;
})();

/** The page may only talk to the services below. Keep this list next to packages/providers. */
const SERVICES = [
  community, 'https://openapi.tripo3d.ai', 'https://*.tripo3d.ai',
  ...configured,
  'https://api.imagine.art', 'https://asset.imagine.art', 'https://cdn.imagine.art', 'https://*.imagine.art', 'https://openrouter.ai', 'https://*.openrouter.ai',
  'https://fal.run', 'https://*.fal.run', 'https://*.fal.ai', 'https://fal.media', 'https://*.fal.media', 'https://api.elevenlabs.io', 'https://api.openai.com',
  // Uploads and results are kept in ordinary cloud storage.
  'https://storage.googleapis.com', 'https://*.googleapis.com', 'https://*.amazonaws.com', 'https://*.r2.cloudflarestorage.com', 'https://*.cloudfront.net',
  // The small models that run in the browser, each checked against a fixed fingerprint.
  'https://huggingface.co', 'https://*.huggingface.co', 'https://*.hf.co', 'https://cdn.jsdelivr.net',
  // Servers on this computer.
  'http://localhost:*', 'http://127.0.0.1:*', 'ws://localhost:*', 'ws://127.0.0.1:*',
];
const policy = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval' blob:", "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'", `img-src 'self' blob: data: ${community} ${configured.join(' ')}`, `media-src 'self' blob: data: ${community} ${configured.join(' ')}`, "font-src 'self' data:",
  `connect-src 'self' blob: data: ${SERVICES.join(' ')}`, "object-src 'none'", "base-uri 'self'", "form-action 'none'",
].join('; ');
const contentPolicy = (): Plugin => ({ name: 'content-policy', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }] });

// Include the interactive notebook without exposing the rest of the helper directory.
function notebookFiles(): Plugin {
  const paths = new Map<string, URL>();
  for (const name of ['Studio-Colab.ipynb', 'NOTICE-colab.txt', 'LICENSE-colab.txt']) {
    paths.set(`notebook/${name}`, new URL(`../../../runtime/${name}`, import.meta.url));
  }
  paths.set('notebook/licenses/Fuobe-MIT.txt', new URL('../../../licenses/Fuobe-MIT.txt', import.meta.url));
  return {
    name: 'studio-notebook',
    generateBundle() {
      for (const [fileName, source] of paths) this.emitFile({ type: 'asset', fileName, source: readFileSync(source) });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = paths.get(req.url?.split('?')[0]?.slice(1) ?? '');
        if (!file) return next();
        res.setHeader('Content-Type', file.pathname.endsWith('ipynb') ? 'application/octet-stream' : 'text/plain; charset=utf-8');
        res.end(readFileSync(file));
      });
    },
  };
}

// Sample clips keep their filenames between releases. Version each URL by its file contents.
const reel = new URL('./public/reel/', import.meta.url);
const clipVersions = Object.fromEntries(readdirSync(reel).filter(file => file.endsWith('.mp4')).map(file =>
  [file, createHash('sha256').update(readFileSync(new URL(file, reel))).digest('hex').slice(0, 12)]
));

export default defineConfig({
  // Relative links, so the same build works on GitHub Pages, on the local helper and from any folder.
  define: {
    'import.meta.env.VITE_HELPER_PORT': JSON.stringify(process.env.PORT ?? '4747'),
    'import.meta.env.STUDIO_COMMUNITY_ORIGIN': JSON.stringify(community),
    'import.meta.env.STUDIO_CLIP_VERSIONS': JSON.stringify(clipVersions),
  },
  base: './', plugins: [studio(), offline(), timing(), react(), tailwindcss(), contentPolicy(), notebookFiles()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('../../vendor/freecut/src', import.meta.url)) },
    dedupe: ['react', 'react-dom'],
  },
  build: {
    target: 'es2023', chunkSizeWarningLimit: 700,
    rollupOptions: { input: ['index.html', 'editing-room.html'].map(file => fileURLToPath(new URL(file, import.meta.url))) },
  },
  worker: { format: 'es', plugins: () => [studio(), offline(), timing()] },
  server: {
    port: 5187,
    proxy: {
      '/api/imagineart/': {
        target: 'http://127.0.0.1:' + (process.env.PORT ?? '4747'),
        changeOrigin: true,
      },
    },
  },
});
