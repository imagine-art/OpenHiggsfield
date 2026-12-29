// PocketBase supplies the verified identity, database transaction and protected file tokens.
// Install alongside the shared community migrations on the user's own host.
routerAdd('POST', '/api/studio/competitions', e => {
  if (!e.auth || !e.auth.verified() || !e.auth.email()) throw new ForbiddenError('Verify your email with the community first.');
  const rules = require(__hooks + '/competition-rules.js');
  const raw = e.requestInfo().body.payload;
  if (typeof raw !== 'string' || raw.length > 36000) throw new BadRequestError('Check your entry and try again.');
  let input;
  try { input = JSON.parse(raw); } catch (_) { throw new BadRequestError('Check the submission format.'); }
  if (!input || typeof input.action !== 'string') throw new BadRequestError('Choose a competition action.');
  let response;
  try {
    $app.runInTransaction(app => {
      const actor = {
        id: e.auth.id, email: e.auth.email().toLowerCase(),
        manager: app.findRecordsByFilter('studio_moderators', 'owner = {:id}', '', 1, 0, { id: e.auth.id }).length > 0
      };
      const now = Date.now();
      if (input.action === 'list') {
        const offset = Number.isSafeInteger(input.offset) && input.offset > 0 ? input.offset : 0;
        const events = app.findRecordsByFilter('studio_competitions', 'category = {:category}', '-created,id', 31, offset,
          { category: String(input.category || 'contest') });
        response = {
          manager: actor.manager, more: events.length > 30,
          items: events.slice(0, 30).map(r => Object.assign({ id: r.id }, rules.summary(JSON.parse(r.getString('journal')), actor, now)))
        };
        return;
      }
      let record, event;
      if (input.action === 'create') {
        event = rules.start(actor, input, now);
        record = new Record(app.findCollectionByNameOrId('studio_competitions'));
        record.set('category', event.category);
      } else {
        record = app.findRecordById('studio_competitions', String(input.id || ''));
        event = JSON.parse(record.getString('journal'));
        if (input.action !== 'read') {
          let file;
          const selected = input.action === 'award' && event.entries.find(row => row.id === input.entry);
          if (input.action === 'nominate' || (selected && selected.post)) {
            if (!actor.manager || actor.id !== event.owner || event.category !== 'grant') throw new ForbiddenError('Only the organizer can select projects.');
            const post = app.findRecordById('studio_posts', selected ? selected.post : String(input.post || ''));
            const creator = app.findRecordById('studio_profiles', post.getString('creator'));
            const user = app.findRecordById('users', creator.getString('owner'));
            if (user.verified() && !post.getBool('blocked') && post.getBool('listed') && !creator.getBool('blocked')) {
              file = { user: user.id, post: post.id, version: post.getString('updated'), title: post.getString('title'), creator: creator.getString('displayName') };
            }
          }
          if (input.action === 'submit') {
            const files = e.findUploadedFiles('entry');
            if (files.length !== 1) throw new BadRequestError('Choose one finished picture or clip.');
            const ext = files[0].name.split('.').pop().toLowerCase();
            if (!['png','jpg','jpeg','webp','mp4','webm'].includes(ext)) throw new BadRequestError('Choose a JPEG, PNG, WebP, MP4 or WebM file.');
            // Discard the original filename to keep the voting gallery blind.
            files[0].name = 'entry_' + $security.randomString(16) + '.' + ext;
            const upload = new Record(app.findCollectionByNameOrId('studio_entries'));
            upload.set('readers', [actor.id, event.owner]);
            upload.set('media', files[0]);
            app.save(upload);
            file = { id: upload.id, media: upload.getString('media'), kind: ['mp4','webm'].includes(ext) ? 'video' : 'image' };
          }
          rules.mutate(event, actor, input, Date.now(), file);
          if (input.action === 'join' || input.action === 'approve') {
            const media = app.findRecordById('studio_entries', input.entry);
            if (input.action === 'approve') media.set('visible', true);
            else media.set('readers+', [actor.id]);
            app.save(media);
          }
        }
      }
      if (input.action !== 'read') {
        record.set('journal', JSON.stringify(event));
        app.save(record);
      }
      response = Object.assign({ id: record.id }, rules.view(event, actor, Date.now()));
    });
  } catch (error) {
    const msg = String(error);
    const index = msg.indexOf('Competition: ');
    if (index !== -1) throw new BadRequestError(msg.slice(index + 13).split('\n')[0]);
    throw error;
  }
  return e.json(200, response);
}, $apis.requireAuth('users'), $apis.bodyLimit(66 * 1024 * 1024));
