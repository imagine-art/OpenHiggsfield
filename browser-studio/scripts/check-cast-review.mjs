// Run after rendering two different scenes for one saved cast member. Inspect
// both next to the reference, record the decisions, save and export the cast.
// CAST_REVIEW must point to that local export. No portraits leave this device.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';

const file = process.argv[2] || process.env.CAST_REVIEW || new URL('../docs/local-runs/cast-review.zip', import.meta.url);
let total = 0;
const files = unzipSync(await readFile(file), {filter(entry) {
  total += entry.originalSize;
  assert.ok(total <= 400 * 1024 * 1024, 'Select one unmodified cast export.');
  return true;
}});
assert.ok(files['details.json'] && files['sheet.png'], 'Export the cast entry with its reference sheet.');
const {document:cast, media} = JSON.parse(strFromU8(files['details.json']));
assert.ok(cast.versions?.length && cast.imageIds.length, 'Save the cast and its review before exporting.');
function image(id) {
  const record = media[id];
  assert.ok(record?.type.startsWith('image/'), 'Missing an original picture.');
  const bytes = files[record.file];
  assert.ok(bytes?.length > 1024, 'A picture is empty.');
  const signature = Buffer.from(bytes.slice(0, 16)).toString('hex');
  assert.match(signature, /^(89504e470d0a1a0a|ffd8ff|52494646.{8}57454250|47494638|.{8}66747970)/, 'Expected a saved picture.');
  return createHash('sha256').update(bytes).digest('hex');
}
const reviewed = cast.versions.at(-1).value;
assert.deepEqual(cast.reviews, reviewed.reviews, 'Save your reviews before exporting.');
const checks = new Map();
for (const shot of reviewed.reviews ?? []) {
  const job = shot.source;
  if (shot.verdict !== 'match' || !job?.model || job.status !== 'done' || !job.from.startsWith('character/' + cast.id + '/') || !job.from.endsWith('/scene')) continue;
  assert.ok(job.sourceIds?.includes(shot.referenceSource), 'A shot has lost the link to its source portrait.');
  const ref = image(shot.reference);
  const picture = image(shot.assetId);
  assert.notEqual(ref, picture, 'The shot is identical to its input.');
  const before = checks.get(ref) ?? [];
  if (before.every(item => item.id !== job.id && item.picture !== picture && item.prompt !== job.prompt))
    before.push({id:job.id, picture, prompt:job.prompt});
  checks.set(ref, before);
}
assert.ok([...checks.values()].some(items => items.length >= 2), 'Review at least two different generated scenes with the same original reference.');
console.log('Two distinct generated shots retain the same source and a recorded human match decision.');
