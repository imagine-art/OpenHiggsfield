// A saved version belongs to one verified account. Protected files use the
// same view rule for download as their records. Versions cannot be reassigned.
migrate((app) => {
  // The earlier stand-alone installer used this same collection. Keep all
  // versions if the operator has already installed it alongside studio_vault.
  if (app.findAllCollections('base').some(item => item.name === 'studio_cloud_assets')) return
  const users = app.findCollectionByNameOrId('users')
  const member = "@request.auth.id != '' && @request.auth.collectionId = '" + users.id + "' && @request.auth.verified = true"
  const owner = member + ' && owner = @request.auth.id'
  const limit = 100 * 1024 * 1024
  app.save(new Collection({
    type: 'base', name: 'studio_cloud_assets',
    listRule: owner, viewRule: owner, updateRule: null, deleteRule: owner,
    createRule: member + ' && @request.body.owner = @request.auth.id',
    fields: [
      { name: 'owner', type: 'relation', collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: 'kind', type: 'select', values: ['image', 'video', 'audio', 'film', 'edit', 'canvas', 'archive'], maxSelect: 1, required: true },
      { name: 'title', type: 'text', max: 140, required: true },
      { name: 'details', type: 'text', max: 48000, required: true },
      { name: 'mime', type: 'text', max: 255, required: true },
      { name: 'bytes', type: 'number', min: 1, max: limit, onlyInt: true, required: true },
      { name: 'digest', type: 'text', pattern: '^[a-f0-9]{64}$', required: true },
      { name: 'payload', type: 'file', maxSize: limit, maxSelect: 1, protected: true, required: true },
      { name: 'created', type: 'autodate', onCreate: true }
    ],
    indexes: [
      'CREATE UNIQUE INDEX studio_cloud_version ON studio_cloud_assets (owner, digest)',
      'CREATE INDEX studio_cloud_newest ON studio_cloud_assets (owner, created)'
    ]
  }))
})
