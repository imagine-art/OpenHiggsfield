// Extend the existing community so posts, follows, saves and competition
// nominations keep their original IDs. Follows and saves stay private.
migrate(app => {
  const users = app.findCollectionByNameOrId('users');
  const profiles = app.findCollectionByNameOrId('studio_profiles');
  const posts = app.findCollectionByNameOrId('studio_posts');
  const member = "@request.auth.id != '' && @request.auth.collectionId = '" + users.id + "' && @request.auth.verified = true";
  const author = member + ' && creator.owner = @request.auth.id';
  const publicPost = 'post.listed = true && post.blocked = false && post.creator.blocked = false';
  const visible = 'creator.blocked = false && ' + publicPost;
  const reviewer = member + ' && @collection.studio_moderators.owner ?= @request.auth.id';
  const relation = (name, collection) => ({
    name, type: 'relation', collectionId: collection.id, required: true, maxSelect: 1, cascadeDelete: true
  });
  const created = () => ({ name: 'created', type: 'autodate', onCreate: true });
  const common = () => [relation('creator', profiles), relation('post', posts), created()];

  const likes = new Collection({
    type: 'base', name: 'studio_likes', listRule: visible, viewRule: visible,
    createRule: author + ' && ' + visible, updateRule: null, deleteRule: author,
    fields: common()
  });
  likes.addIndex('studio_likes_once', true, 'creator, post', '');
  likes.addIndex('studio_likes_post', false, 'post', '');
  app.save(likes);

  const comments = new Collection({
    type: 'base', name: 'studio_comments',
    listRule: visible + ' && blocked = false', viewRule: visible + ' && blocked = false',
    createRule: author + ' && ' + visible + ' && @request.body.blocked:isset = false',
    updateRule: null,
    deleteRule: member + ' && (creator.owner = @request.auth.id || post.creator.owner = @request.auth.id)',
    fields: common().concat([
      { name: 'message', type: 'text', required: true, max: 2000 },
      { name: 'blocked', type: 'bool' }
    ])
  });
  comments.addIndex('studio_comments_post', false, 'post, created', '');
  app.save(comments);

  function reports(subject, collection, allowed) {
    const name = 'studio_' + subject + '_reports';
    const queue = new Collection({
      type: 'base', name, listRule: reviewer, viewRule: reviewer,
      createRule: member + ' && @request.body.owner = @request.auth.id && ' + allowed +
        ' && @request.body.resolved:isset = false && @request.body.reviewer:isset = false && @request.body.decision:isset = false',
      updateRule: null, deleteRule: null,
      fields: [
        relation('owner', users), relation(subject, collection), created(),
        { name: 'reason', type: 'text', required: true, max: 2000 },
        { name: 'resolved', type: 'bool' }, { name: 'reviewer', type: 'text', max: 32 },
        { name: 'decision', type: 'text', max: 16 }
      ]
    });
    queue.addIndex(name + '_open', true, 'owner, ' + subject, 'resolved = 0');
    app.save(queue);
  }
  reports('profile', profiles, 'profile.blocked = false && profile.owner != @request.auth.id');
  reports('comment', comments, 'comment.blocked = false && comment.creator.owner != @request.auth.id' +
    ' && comment.creator.blocked = false && comment.post.listed = true && comment.post.blocked = false && comment.post.creator.blocked = false');
}, app => {
  for (const name of ['studio_comment_reports', 'studio_profile_reports', 'studio_comments', 'studio_likes'])
    app.delete(app.findCollectionByNameOrId(name));
});
