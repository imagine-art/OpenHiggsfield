/** Keeps the parts apart: every package may use only the ones listed here, and features never use each other. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const MAY = { contracts: [], catalog: ['contracts'], providers: ['contracts'], 'studio-core': ['contracts', 'catalog'], scenes: ['catalog'], 'on-device': ['catalog'], ui: [] };
// The page and the rates script read the public price list with the same code.
const SHARED = new Set([join(root, 'scripts/rates/imagineart-rates.mjs')]);
// The helper's only package: the official ImagineArt client.
const HELPER = new Set(['@imagineartofficial/sdk']);
const REACT = new Set(['ui']); const problems = [];
const files = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return n === 'node_modules' || n === 'dist' || n === 'vendor' ? [] : statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mts|mjs|css)$/.test(n) ? [p] : []; });
const imports = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+|@import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const say = (file, what) => problems.push(`${relative(root, file)}: ${what}`);
for (const [name, may] of Object.entries(MAY)) for (const file of files(join(root, 'packages', name))) for (const from of imports(readFileSync(file, 'utf8'))) {
  const other = /^@openhiggsfield\/([^/]+)(\/.*)?$/.exec(from); if (other && other[1] !== name && !may.includes(other[1])) say(file, `packages/${name} may not use ${from}`); if (from.startsWith('.') && !resolve(dirname(file), from).startsWith(join(root, 'packages', name) + sep)) say(file, `reaches outside its package: ${from}`); if (!REACT.has(name) && /^react(-dom)?(\/|$)/.test(from)) say(file, 'only packages/ui and the page may use React');
}
for (const name of readdirSync(join(root, 'packages'))) if (!name.startsWith('.') && !(name in MAY)) problems.push(`packages/${name} is not listed in scripts/check-boundaries.mjs`);
const src = join(root, 'apps/web/src'); const part = (path) => { const p = relative(src, path).split(sep); return p[0] === 'features' ? `features/${p[1]}` : p.length > 1 ? p[0] : 'root'; };
for (const file of files(src)) for (const from of imports(readFileSync(file, 'utf8'))) {
  if (/^@openhiggsfield\/[^/]+\/src/.test(from)) say(file, `use the package entry, not ${from}`); if (!from.startsWith('.')) continue; const target = resolve(dirname(file), from); if (SHARED.has(target)) continue; if (!target.startsWith(src + sep)) { say(file, `reaches outside the page: ${from}`); continue; } const here = part(file); const there = part(target);
  if (here.startsWith('features/') && there.startsWith('features/') && here !== there) say(file, `a feature may not use another feature (${there}). Move the shared part to kit/`); if (here.startsWith('features/') && there === 'shell') say(file, 'a feature may not use the shell'); if (here === 'kit' && (there === 'shell' || there.startsWith('features/'))) say(file, `kit may not use ${there}`); if (here === 'shell' && there.startsWith('features/')) say(file, 'the shell knows features only through features.ts');
}
for (const file of files(join(root, 'apps/runner'))) for (const from of imports(readFileSync(file, 'utf8'))) if (!from.startsWith('node:') && !from.startsWith('.') && !HELPER.has(from)) say(file, `the helper may not use ${from}`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); } console.log('Boundaries are clean.');
