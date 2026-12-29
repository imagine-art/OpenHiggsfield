// Copy to the sharing server's pb_migrations directory. This collection contains
// immutable storyboard snapshots only. The owners' projects never leave IndexedDB.
migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const member = "@request.auth.id != '' && @request.auth.collectionId = '" + users.id + "'"
  const owner = member + ' && owner = @request.auth.id'
  const account = { type: 'relation', collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true }
  app.save(new Collection({
    type: 'base', name: 'studio_shares',
    listRule: owner,
    viewRule: member + ' && (owner = @request.auth.id || recipient = @request.auth.id)',
    createRule: owner + ' && recipient != @request.auth.id && (permission = "remix" || storyboard = "")',
    updateRule: null,
    deleteRule: owner,
    fields: [
      { ...account, name: 'owner' }, { ...account, name: 'recipient' },
      { name: 'permission', type: 'select', values: ['read', 'remix'], maxSelect: 1, required: true },
      { name: 'title', type: 'text', max: 300, required: true },
      { name: 'summary', type: 'text', max: 160000, required: true },
      { name: 'storyboard', type: 'text', max: 160000 },
      { name: 'created', type: 'autodate', onCreate: true }
    ],
    indexes: ['CREATE INDEX studio_shares_owner ON studio_shares (owner)']
  }))
}, (app) => {
  app.delete(app.findCollectionByNameOrId('studio_shares'))
})
