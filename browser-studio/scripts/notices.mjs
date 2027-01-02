/** Collects the licences of everything that ships with the page. Use --check to only compare. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)); const read = (p) => readFileSync(join(root, p), 'utf8'); const lock = JSON.parse(read('package-lock.json')).packages; const allowed = /^(MIT|ISC|Apache-2\.0|BSD-[23]-Clause|OFL-1\.1|0BSD|CC0-1\.0|Unlicense)$/;
const seen = new Map(); const visit = (name, from) => { const paths = []; let at = from; while (at) { paths.push(`${at}/node_modules/${name}`); at = at.includes('/node_modules/') ? at.slice(0, at.lastIndexOf('/node_modules/')) : ''; } paths.push(`node_modules/${name}`); const path = paths.find((p) => lock[p]); if (!path) throw Error(`Missing dependency in lockfile: ${name}`); const info = lock[path]; if (info.link) { for (const d of Object.keys(lock[info.resolved].dependencies ?? {})) visit(d, info.resolved); return; } if (seen.has(path)) return; seen.set(path, { name, version: info.version }); for (const d of Object.keys(info.dependencies ?? {})) visit(d, path); };
visit('@openhiggsfield/web', ''); visit('@openhiggsfield/teams', '');
visit('@openhiggsfield/editing-room', '');
const wrong = []; const parts = [];
// Only these exact, unmodified npm releases are included under MPL-2.0.
// The upstream source links use each published package's gitHead.
const mplSources = {
  'mediabunny 1.66.8': 'https://github.com/Vanilagy/mediabunny/tree/4a470008c6ec73c0ae614d7446e84374f78770ac',
  '@mediabunny/prores 1.66.8': 'https://github.com/Vanilagy/mediabunny/tree/4a470008c6ec73c0ae614d7446e84374f78770ac/packages/prores',
  'turbores 1.2.7': 'https://github.com/Vanilagy/turbores/tree/bfe7b4f8f4954f991819ad3501cb98d3e63e422f',
};
// These npm tarballs supply a licence identifier without a separate text file.
const separate = {
  'embla-carousel 8.6.0':'embla-carousel.txt',
  'embla-carousel-react 8.6.0':'embla-carousel.txt',
  'embla-carousel-reactive-utils 8.6.0':'embla-carousel.txt',
  'onnxruntime-common 1.31.1':'onnxruntime.txt',
  'onnxruntime-web 1.31.1':'onnxruntime.txt',
  'react-resizable-panels 3.0.6':'react-resizable-panels.txt',
  'signalsmith-stretch 1.3.2':'signalsmith-stretch.txt',
  'guid-typescript 1.0.9':'guid-typescript.txt'
};
// These releases include the complete MIT terms in LICENSE-MIT and license
// respectively, but have no singular "license" field in package.json.
const bundledMIT = new Set(['fuzzy 0.1.3', 'khroma 2.1.0']);
for (const [path, p] of [...seen].sort((a, b) => a[1].name.localeCompare(b[1].name))) {
  const meta = JSON.parse(read(`${path}/package.json`));
  const title = `${p.name} ${p.version}`;
  const declared = String(meta.license ?? (bundledMIT.has(title) ? 'MIT' : ''));
  const license = declared === '(MPL-2.0 OR Apache-2.0)' ? 'Apache-2.0' : declared;
  if (meta.version !== p.version || meta.name !== p.name) wrong.push(`Installed package at ${path} does not match ${title}.`);
  // pdf-lib and Excalidraw use pako's MIT wrapper and Zlib implementation. Preserve both
  // texts: the npm package's top-level LICENSE contains only its MIT terms.
  const pako = ['pako 1.0.11', 'pako 2.0.3', 'pako 2.1.0'].includes(title) && license === '(MIT AND Zlib)';
  const source = license === 'MPL-2.0' && mplSources[title];
  if (!allowed.test(license) && !pako && !source) wrong.push(`${p.name} has the licence "${license}", which is not on the allowed list.`);
  const file = readdirSync(join(root, path)).find((n) => /^licen[cs]e/i.test(n));
  let text = file ? read(join(path,file)).trim() : separate[title] && read(join('licenses',separate[title])).trim();
  if (license === 'OFL-1.1' && text) text = text.replace(/[ \t]+$/gm, '');
  // Earlier Radix tarballs omit the monorepo's shared MIT licence.
  if (license === 'MIT' && p.name.startsWith('@radix-ui/') && meta.repository?.url === 'git+https://github.com/radix-ui/primitives.git') {
    text ??= read('licenses/radix-primitives.txt').trim();
  }
  if (title === 'fastdom 1.0.12' || title === 'strictdom 1.0.1') {
    text ??= read(join(path, 'README.md')).split(/^## License\s*$/m)[1]?.trim();
  }
  if (title === '@excalidraw/excalidraw 0.18.1') text ??= read('apps/web/src/features/layers/EXCALIDRAW-LICENSE.txt').trim();
  if (pako) {
    const header = read(join(path, 'lib/zlib/deflate.js')).match(/^\/\/ \(C\) 1995[\s\S]+?source distribution\./m)?.[0];
    if (!header) wrong.push('pako needs the original Zlib source notice.');
    else if (text) text += '\n\n' + header;
  }
  if (!text) wrong.push(title + ' needs a copy of its licence.');
  if (source) text = `The unmodified source for ${title} is available under MPL-2.0 at ${source}\n\n${text}`;
  // Check every nested install, but publish each distinct notice only once.
  if (parts.some((part) => part.title === title && part.license === license && part.text === text)) continue;
  parts.push({ title, license, url: `https://www.npmjs.com/package/${p.name}`, text });
}
const borrowed = JSON.parse(read('scripts/borrowed.json')); for (const b of borrowed) {
  if (!allowed.test(b.license) && !(b.name === 'CMUdict' && b.license === 'BSD-like')) wrong.push(b.name + ' has an unsupported license.');
  if (!existsSync(join(root, 'licenses', b.file)) || !read('licenses/' + b.file).trim()) wrong.push(b.file + ' is missing or empty.');
}
const line = '='.repeat(78); const full = `OpenHiggsfield includes work by other people. Thank you.\nIts own licence is Apache-2.0: https://github.com/imagine-art/OpenHiggsfield/blob/main/LICENSE\n\n${[...borrowed.map((b) => ({ title: `${b.name}, by ${b.by}`, license: b.license, url: b.url, text: `${b.what}.\n\n${read(`licenses/${b.file}`).trim()}` })), ...parts].map((p) => `${line}\n${p.title}\n${p.license}\n${p.url}\n${line}\n\n${p.text}\n`).join('\n')}`;
const short = `# Third-party notices\n\n<!-- Written by "npm run notices". Change scripts/borrowed.json instead. -->\n\nThe full licence texts ship with the page as \`third-party-notices.txt\` and are kept in \`licenses/\`.\n\n## Copied or adapted\n\n| Project | By | Licence | What |\n| --- | --- | --- | --- |\n${borrowed.map((b) => `| [${b.name}](${b.url}) | ${b.by} | ${b.license} | ${b.what} |`).join('\n')}\n\n## Packages\n\n| Package | Licence |\n| --- | --- |\n${parts.map((p) => `| ${p.title} | ${p.license} |`).join('\n')}\n\n## Loaded only when you use them\n\nThe optional image and caption workers fetch these files on first use and check their fingerprints. Pixel art and speech use the bundled ONNX Runtime Web package and can load verified model files from the local launcher.\n\n| File | Licence | For |\n| --- | --- | --- |\n| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | MIT | Runs the models below |\n| [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) | Apache-2.0 | Measure depth |\n| [BiRefNet lite](https://huggingface.co/studioludens/birefnet-lite-512) | MIT | Cut out |\n| [MODNet](https://huggingface.co/Xenova/modnet) | Apache-2.0 | Cut out |\n| [Whisper tiny.en](https://huggingface.co/Xenova/whisper-tiny.en) | Apache-2.0 | Caption English speech |\n| [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) | BSD-3-Clause | Enlarge |\n\nThe model files that ComfyUI workflows ask for have their own licences. The app names the file, its size and its page before you download it, and \`packages/providers/src/workflows/weights.json\` lists all of them.\n`;
for (const [path, text] of [['apps/web/public/third-party-notices.txt', full], ['THIRD-PARTY-NOTICES.md', short]]) { if (process.argv.includes('--check')) { if (!existsSync(join(root, path)) || read(path) !== text) wrong.push(`${path} is out of date. Run "npm run notices".`); } else if (!wrong.length) writeFileSync(join(root, path), text); }
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); } console.log(`${borrowed.length} projects and ${parts.length} packages credited.`);
