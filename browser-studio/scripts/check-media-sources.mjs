// Offline source and distribution inventory. No dependency installation or network.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFile(join(base, path));
const text = async path => (await read(path)).toString('utf8');
const json = async path => JSON.parse(await text(path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const flags = new Set(process.argv.slice(2));
for (const flag of flags) assert(['--list', '--review', '--dist'].includes(flag), 'Unknown option ' + flag);

const sources = await text('docs/media-sources.md');
const groups = [];
const errors = [];
const changed = message => errors.push(message);
for (const line of sources.split('\n')) {
  if (!line.startsWith('| `')) continue;
  const [path, origin, terms, refs, total] = line.slice(1, -1).split('|').map(s => s.trim());
  const pattern = path.slice(1, -1);
  const seal = /^(\d+) <!-- ([a-f0-9]{64}) -->$/.exec(total);
  assert(seal && origin.length >= 12 && ['Studio','Studio + model','Screen'].includes(terms), line);
  const tests = Array.from(refs.matchAll(/\]\(\.\.\/([a-zA-Z0-9/._-]+)\)/g), m => m[1]);
  assert(tests.length && !tests.some(path => path.includes('..')), line);
  for (const path of tests) assert((await stat(join(base, path))).isFile(), path);
  assert(/^[\w./*-]+$/.test(pattern) && !pattern.includes('..'), pattern);
  groups.push({
    pattern, origin, terms, tests, count: Number(seal[1]), expected: seal[2], files: [],
    match: new RegExp('^' + pattern.replaceAll('.', '\\.').replaceAll('*', '[^/]*') + '$'),
  });
}
assert(groups.length, 'Missing media table');
const publicDir = 'apps/web/public/';
const dist = 'apps/web/dist/';
const ignore = new Set(['node_modules', '.git', 'coverage', '.DS_Store']);
const media = /\.(?:jpg|jpeg|png|gif|webp|avif|bmp|heic|ico|tiff?|svgz?|webm|mp[34]|m4[av]|mov|avi|mkv|flac|wav|opus|aiff?|aac|ogg|oga|mid|srt|vtt|tt[fc]|otf|woff2?|glb|gltf|pdf)$/i;
const code = /\.(?:[mc]?[jt]sx?|md|css|json|txt|html|ipynb|lock|toml|ya?ml|py|sh)$/i;
const table = new Map();
const publicFiles = new Map();
const fonts = new Set();

async function walk(dir, built = false) {
  for (const ent of await readdir(join(base, dir), {withFileTypes: true})) {
    const path = posix.join(dir, ent.name);
    if (ignore.has(ent.name) || /^\.env($|\.)/.test(ent.name) || ent.name.endsWith('.local')) continue;
    if (!built && [dist.slice(0,-1), 'apps/web/release-files'].includes(path)) continue;
    if (ent.isDirectory()) {
      await walk(path, built);
      continue;
    }
    assert(ent.isFile(), 'Review non-regular file ' + path);
    if (!media.test(path)) {
      if (built && path.endsWith('.wasm')) continue;
      if (!code.test(path) && !['LICENSE','.gitignore'].includes(ent.name)) changed('Unclassified file ' + path);
      continue;
    }
    const bytes = await read(path);
    const digest = hash(bytes);
    if (!built) {
      const rows = groups.filter(group => group.match.test(path));
      if (rows.length !== 1) {
        changed(path + ' has ' + rows.length + ' source rows');
        continue;
      }
      rows[0].files.push(path);
      table.set(path, digest);
      if (path.startsWith(publicDir)) publicFiles.set(path.slice(publicDir.length), digest);
    } else {
      const name = path.slice(dist.length);
      const font = /^assets\/((inter|space-grotesk)-[\w-]+-wght-normal)-[\w-]+\.woff2$/.exec(name);
      if (font) {
        const source = 'node_modules/@fontsource-variable/' + font[2] + '/files/' + font[1] + '.woff2';
        assert.equal(hash(await read(source)), digest, path);
        assert(!fonts.has(source), 'Duplicate font subset ' + source);
        fonts.add(source);
        if (flags.has('--list')) console.log([path, digest, 'OFL-1.1', source].join('\t'));
      } else {
        assert.equal(publicFiles.get(name), digest, 'Unregistered or changed build media ' + name);
        publicFiles.delete(name);
      }
    }
  }
}

await walk('');
for (const group of groups) {
  const rows = group.files.sort().map(path => table.get(path) + '  ' + path + '\n');
  const actual = hash(rows.join(''));
  if (group.count !== rows.length || group.expected !== actual || !rows.length) {
    changed('Recheck ' + group.pattern);
    if (flags.has('--review')) console.log(group.pattern + '\t' + rows.length + ' <!-- ' + actual + ' -->');
  }
  if (flags.has('--list')) for (const path of group.files) {
    console.log([path, table.get(path), group.terms, group.origin, ...group.tests].join('\t'));
  }
}

const verify = (path, expected) => {
  assert.match(expected, /^[a-f0-9]{64}$/, path);
  assert.equal(table.get(path), expected, 'Does not match the generation record for ' + path);
};
const previews = await json('docs/preview-media.json');
assert.equal(previews.length, 64);
assert.equal(new Set(previews.map(row => row.path)).size, 64);
for (const item of previews) {
  assert(item.scene.world && item.scene.mood && item.width > 0 && item.height > 0, item.path);
  verify(publicDir + item.path, item.sha256);
}
const runs = 'docs/local-runs/';
const cutout = await json(runs + 'cutout.json');
assert.equal(cutout.model, 'U²-NetP');
assert.equal(cutout.licence, 'Apache-2.0');
assert.equal(cutout.input, publicDir + 'reel/product-shot.jpg');
assert.equal(cutout.file, publicDir + 'example-cutout.png');
assert((await text('packages/on-device/src/subject-worker.js')).includes(cutout.weights));
verify(cutout.file, cutout.sha256);
const image = await json(runs + 'image.json');
for (const [id, model, file] of [
  ['image', 'Z-Image Turbo', 'image.png'], ['sprite', 'Mini Pixel Art L-P1', 'sprite.png'],
  ['speech', 'Kokoro-82M v1.0 ONNX Q8', 'speech.wav'], ['canvas', 'Kokoro-82M v1.0 ONNX Q8', 'canvas.wav'],
]) {
  const proof = await json(runs + id + '.json');
  assert.equal(proof.model, model);
  assert.equal(proof.licence, id === 'sprite' ? 'MIT' : 'Apache-2.0');
  assert.equal(proof.file, file);
  verify(runs + file, proof.sha256);
}
const dialogue = await json(runs + 'dialogue.json');
assert.equal(dialogue.model, 'Kokoro-82M v1.0 ONNX Q8');
assert.equal(dialogue.licence, 'Apache-2.0');
for (const file of ['dialogue.wav','dialogue-first.wav','dialogue.srt']) verify(runs + file, dialogue.sha256[file]);
for (const mode of ['image', 'region']) {
  const dir = 'docs/controls/' + mode + '-real/';
  const report = await json(dir + 'evidence.json');
  assert.equal(report.request.model, image.model);
  assert.equal(report.source, image.sha256);
  assert.equal(report.licence, 'Apache-2.0');
  const lookup = mode === 'region' ? report.hashes : {
    ...Object.fromEntries(Object.entries(report.native).map(([id, sum]) => [id + '.png', sum])),
    ...Object.fromEntries(Object.entries(report.screens).map(([id, sum]) => [id + '.jpg', sum])),
  };
  for (const path of table.keys()) if (path.startsWith(dir)) verify(path, lookup[path.slice(dir.length)]);
}
verify('docs/shorts-review/episode.mp4', (await json('docs/shorts-review/episode-1440.json')).sha256);
const credits = await text(publicDir + 'third-party-notices.txt');
for (const name of ['Lucide Icons', 'Feather project', 'U²-NetP', 'Kokoro-82M', 'mini-pixel-art']) {
  assert(credits.includes(name), 'Missing credit for ' + name);
}
assert.match(await text('LICENSE'), /Apache License\s+Version 2\.0/);
const count = publicFiles.size;
if (flags.has('--dist')) {
  await walk(dist, true);
  assert.deepEqual([...publicFiles.keys()], []);
  assert.equal(fonts.size, 12);
  assert.equal([...fonts].filter(path => path.includes('/inter/')).length, 8);
}
if (errors.length) throw Error(errors.join('\n'));
console.log('Verified ' + table.size + ' files in ' + groups.length + ' source groups, including ' +
  count + ' public assets and ' + (table.size - count) + ' documentation files.' +
  (flags.has('--dist') ? ' Distribution matches, including ' + fonts.size + ' font subsets.' : ''));
