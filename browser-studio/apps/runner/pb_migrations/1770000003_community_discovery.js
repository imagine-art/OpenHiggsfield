// Keep the original migration stable. Hosts that already have some of these
// fields retain their files and records when installing the new screens.
migrate(app => {
  const profiles = app.findCollectionByNameOrId('studio_profiles');
  const posts = app.findCollectionByNameOrId('studio_posts');
  const extend = (collection, fields) => {
    const missing = fields.filter(field => !collection.fields.getByName(field.name));
    if (!missing.length) return;
    for (const field of missing) collection.fields.add(field);
    app.save(collection);
  };
  extend(profiles, [
    new TextField({ name: 'headline', max: 100 }),
    new TextField({ name: 'website', max: 500 }),
    new FileField({
      name: 'photo', maxSelect: 1, maxSize: 2 * 1024 * 1024,
      mimeTypes: ['image/jpeg', 'image/webp', 'image/png'], protected: true
    })
  ]);
  extend(posts, [
    new TextField({ name: 'settings', max: 16000 }),
    new TextField({ name: 'modelName', max: 160 })
  ]);
  if (app.findAllCollections('base').some(item => item.name === 'studio_follows')) return;

  const member = '@request.auth.id != "" && @request.auth.verified = true';
  const own = member + ' && owner = @request.auth.id';
  const relation = (name, collection) => ({
    name, type: 'relation', collectionId: collection.id, required: true, maxSelect: 1, cascadeDelete: true
  });
  const follows = new Collection({
    type: 'base', name: 'studio_follows',
    listRule: own, viewRule: own, updateRule: null, deleteRule: own,
    createRule: member + ' && @request.body.owner = @request.auth.id && creator.blocked = false && creator.owner != @request.auth.id',
    fields: [
      relation('owner', app.findCollectionByNameOrId('users')), relation('creator', profiles),
      { name: 'created', type: 'autodate', onCreate: true },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }
    ]
  });
  follows.addIndex('idx_studio_follows_0', true, 'owner, creator', '');
  app.save(follows);
});
