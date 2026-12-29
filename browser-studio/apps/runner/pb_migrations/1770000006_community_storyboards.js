// Existing posts keep their media and story. A read-only post only stores its
// public shot list, never the editable cast and camera data.
migrate(app => {
  const profiles = app.findCollectionByNameOrId('studio_profiles');
  profiles.fields.add(new TextField({ name: 'country', max: 80 }));
  app.save(profiles);

  const posts = app.findCollectionByNameOrId('studio_posts');
  posts.fields.add(new TextField({ name: 'tags', max: 300 }));
  posts.fields.add(new TextField({ name: 'summary', max: 160000 }));
  posts.fields.getByName('story').max = 160000;
  posts.fields.getByName('media').required = false;
  posts.fields.getByName('kind').values = ['image', 'video', 'storyboard'];
  const rules = ' && (story = "" || summary = "") && (kind != "storyboard" || story != "" || summary != "")';
  posts.createRule += rules;
  // Publishing an edited version requires a fresh review. Unpublishing or
  // restoring a post must not change its original sharing permission.
  posts.updateRule += ' && @request.body.story:changed = false && @request.body.summary:changed = false';
  app.save(posts);
});
