// Copy both pb_hooks and pb_migrations to the dedicated PocketBase host.
// Only custom routes can read or change ballots, invitations and decisions.
migrate(app => {
  const users = app.findCollectionByNameOrId('users');
  const ledger = new Collection({
    type: 'base', name: 'studio_competitions',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'journal', type: 'text', max: 4000000, required: true, hidden: true },
      { name: 'category', type: 'select', values: ['contest', 'grant', 'earn'], maxSelect: 1, required: true },
      { name: 'created', type: 'autodate', onCreate: true }
    ]
  });
  app.save(ledger);
  const readers = '@request.auth.id != "" && @request.auth.verified = true && (visible = true || readers ?= @request.auth.id)';
  app.save(new Collection({
    type: 'base', name: 'studio_entries', listRule: null, viewRule: readers,
    createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'readers', type: 'relation', hidden: true, maxSelect: 6, collectionId: users.id },
      { name: 'visible', type: 'bool' },
      { name: 'media', type: 'file', protected: true, required: true, maxSelect: 1, maxSize: 64 * 1024 * 1024,
        mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm'] }
    ]
  }));
}, app => {
  app.delete(app.findCollectionByNameOrId('studio_entries'));
  app.delete(app.findCollectionByNameOrId('studio_competitions'));
});
