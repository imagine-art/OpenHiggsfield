// PocketBase JS migration for a dedicated community. Apply on the host, never in the browser.
// Create the invited users in the dashboard and configure mail delivery there.
// To grant moderation, add a user's ID to studio_moderators from the dashboard.
migrate(app => {
  const users = app.findCollectionByNameOrId('users');
  users.otp.enabled = true;
  users.otp.duration = 180;
  users.otp.length = 8;
  app.save(users);

  const member = '@request.auth.id != "" && @request.auth.verified = true';
  const own = member + ' && owner = @request.auth.id';
  const createOwned = member + ' && @request.body.owner = @request.auth.id';
  const unchanged = name => '@request.body.' + name + ':changed = false';
  const add = (name, fields, read, createRule, updateRule, deleteRule, unique = []) => {
    const collection = new Collection({
      type: 'base', name, listRule: read, viewRule: read, createRule, updateRule, deleteRule,
      fields: fields.concat([
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }
      ])
    });
    unique.forEach((columns, index) => collection.addIndex('idx_' + name + '_' + index, true, columns, ''));
    app.save(collection);
    return collection;
  };
  const relation = (name, collection) => ({
    name, type: 'relation', collectionId: collection.id, required: true, maxSelect: 1, cascadeDelete: true
  });
  const text = (name, max, required = true) => ({ name, type: 'text', required, max });
  const select = (name, values) => ({ name, type: 'select', required: true, maxSelect: 1, values });
  const file = (name, maxSize, mimeTypes) => ({
    name, type: 'file', required: true, maxSelect: 1, maxSize, mimeTypes, protected: true
  });
  const owner = () => relation('owner', users);
  const blocked = () => ({ name: 'blocked', type: 'bool' });
  const noBlock = ' && @request.body.blocked:isset = false';
  const manager = member + ' && @collection.studio_moderators.owner ?= @request.auth.id';

  add('studio_moderators', [owner()], own, null, null, null, ['owner']);

  const profiles = add('studio_profiles', [
    owner(), { ...text('handle', 32), pattern: '^[a-z0-9][a-z0-9_-]{2,31}$' },
    text('displayName', 64), text('bio', 500, false), blocked()
  ], 'blocked = false || (' + own + ')',
  createOwned + ' && @request.body.handle != "studio-library"' + noBlock,
  own + ' && ' + unchanged('owner') + ' && ' + unchanged('handle') + ' && blocked = false' + noBlock,
  own + ' && blocked = false', ['owner', 'handle']);

  const author = member + ' && creator.owner = @request.auth.id';
  const visible = 'blocked = false && creator.blocked = false';
  const listed = 'listed = true && ' + visible;
  const media = ['image/jpeg','image/webp','image/png','image/gif','image/avif','video/mp4','video/webm'];
  const posts = add('studio_posts', [
    relation('creator', profiles), text('title', 120), text('caption', 1500, false),
    select('kind', ['image','video']), file('media', 64 * 1024 * 1024, media),
    text('story', 16000, false), text('credit', 250, false), blocked(), { name: 'listed', type: 'bool' }
  ], '(' + listed + ') || (' + author + ')',
  author + ' && creator.blocked = false' + noBlock,
  author + ' && ' + unchanged('creator') + ' && ' + visible + noBlock,
  author + ' && ' + visible);

  const accessible = 'post.listed = true && post.blocked = false && post.creator.blocked = false';
  add('studio_saves', [owner(), relation('post', posts)], own, createOwned + ' && ' + accessible,
    null, own, ['owner, post']);
  add('studio_reports', [
    owner(), relation('post', posts), text('reason', 1000), { name: 'resolved', type: 'bool' },
    text('reviewer', 32, false), text('decision', 16, false)
  ], manager, createOwned + ' && ' + accessible + ' && @request.body.resolved:isset = false' +
    ' && @request.body.reviewer:isset = false && @request.body.decision:isset = false',
  null, null, ['owner, post']);

  // Private backups have their own access rules and file tokens, even for moderators.
  add('studio_vault', [
    owner(), text('title', 140), select('kind', ['image','audio','video','cinema','edit']),
    file('data', 128 * 1024 * 1024, [])
  ], own, createOwned, null, own);
});
