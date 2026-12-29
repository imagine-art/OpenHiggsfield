import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const migration = readFileSync(new URL('../pb_migrations/1770000001_community.js', import.meta.url), 'utf8');
const review = readFileSync(new URL('../pb_hooks/community.pb.js', import.meta.url), 'utf8');

test('protects private files, limits moderator access and prevents public ownership changes', () => {
  class Collection {
    declare name: string;
    declare listRule: string | null;
    declare viewRule: string | null;
    declare createRule: string | null;
    declare updateRule: string | null;
    declare fields: { name: string; protected?: boolean }[];
    id: string;
    indexes: string[] = [];
    constructor(options: { name: string }) { Object.assign(this, options); this.id = options.name; }
    addIndex(_: string, unique: boolean, columns: string) { if (unique) this.indexes.push(columns); }
  }
  const collections = new Map<string, Collection>();
  const users = { name: 'users', id: 'users', otp: { enabled: false } };
  const app = {
    save: (collection: Collection) => collections.set(collection.name, collection),
    findCollectionByNameOrId: () => users,
  };
  runInNewContext(migration, { Collection, migrate: (up: (a: typeof app) => void) => up(app) });
  assert.equal(users.otp.enabled, true);
  const vault = collections.get('studio_vault')!;
  assert.match(vault.viewRule!, /owner = @request.auth.id/);
  assert.doesNotMatch(vault.viewRule!, /moderator/);
  assert.equal(vault.fields.find(f => f.name === 'data')?.protected, true);
  assert.equal(vault.updateRule, null);
  const posts = collections.get('studio_posts')!;
  assert.match(posts.viewRule!, /listed = true && blocked = false && creator.blocked = false/);
  assert.equal(posts.fields.find(f => f.name === 'media')?.protected, true);
  assert.match(posts.createRule!, /creator.owner = @request.auth.id/);
  assert.match(posts.updateRule!, /creator:changed = false/);
  assert.match(posts.updateRule!, /blocked:isset = false/);
  assert.doesNotMatch(posts.updateRule!, /moderator/);
  assert.equal(collections.get('studio_moderators')!.createRule, null);
  assert.equal(collections.get('studio_reports')!.updateRule, null);
  assert.match(collections.get('studio_reports')!.listRule!, /studio_moderators/);
  assert.deepEqual(collections.get('studio_saves')!.indexes, ['owner, post']);
  assert.deepEqual(collections.get('studio_profiles')!.indexes, ['owner', 'handle']);
});

test('only a verified reviewer can resolve a pending report, once, in one transaction', () => {
  const reportId = '0123456789abcde';
  function record(data: Record<string, string | boolean>) {
    return { data, getString: (field: string) => data[field], getBool: (field: string) => data[field],
      set: (field: string, value: string | boolean) => { data[field] = value; } };
  }
  const report = record({ post: 'post', resolved: false });
  const post = record({ blocked: false });
  const saved: unknown[] = [];
  let moderator = false;
  const tx = {
    findRecordsByFilter: () => moderator ? [{ owner: 'reviewer' }] : [],
    findRecordById: (name: string) => name === 'studio_reports' ? report : post,
    save: (row: unknown) => saved.push(row),
  };
  let handle!: (e: unknown) => void;
  runInNewContext(review, {
    ForbiddenError: Error, BadRequestError: Error, $apis: { requireAuth: () => {} },
    $app: { runInTransaction: (task: (app: typeof tx) => void) => task(tx) },
    routerAdd: (method: string, path: string, action: typeof handle) => {
      assert.equal(method, 'POST'); assert.equal(path, '/api/studio/community/review'); handle = action;
    },
  });
  const decide = (verified: boolean, hide: boolean) => handle({
    auth: { id: 'reviewer', verified: () => verified }, requestInfo: () => ({ body: { report: reportId, hide } }),
    json: (code: number) => assert.equal(code, 200)
  });
  assert.throws(() => decide(false, true), /Verify/);
  assert.throws(() => decide(true, true), /assigned/);
  assert.deepEqual(saved, []);
  moderator = true;
  decide(true, true);
  assert.equal(post.data.blocked, true);
  assert.equal(report.data.resolved, true);
  assert.equal(report.data.reviewer, 'reviewer');
  assert.equal(report.data.decision, 'hide');
  assert.deepEqual(saved, [post, report]);
  assert.throws(() => decide(true, false), /already/);
});
