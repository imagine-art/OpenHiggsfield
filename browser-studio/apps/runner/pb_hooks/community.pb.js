// Reviewers may hide the reported item. The client cannot nominate a different
// record, change a post's contents or grant itself write access.
routerAdd('POST', '/api/studio/community/review', e => {
  if (!e.auth || !e.auth.verified()) throw new ForbiddenError('Verify your email to review reports.');
  const body = e.requestInfo().body;
  if (typeof body.report !== 'string' || !/^[a-z0-9]{15}$/.test(body.report) || typeof body.hide !== 'boolean')
    throw new BadRequestError('Choose a report and a decision.');
  const subject = body.subject === undefined ? 'post' : body.subject;
  if (!['post', 'comment', 'profile'].includes(subject)) throw new BadRequestError('Choose a valid report type.');
  const queue = subject === 'post' ? 'studio_reports' : 'studio_' + subject + '_reports';

  $app.runInTransaction(app => {
    const reviewer = app.findRecordsByFilter('studio_moderators', 'owner = {:id}', '', 1, 0, { id: e.auth.id });
    if (!reviewer.length) throw new ForbiddenError('Only an assigned reviewer can resolve a report.');
    const report = app.findRecordById(queue, body.report);
    if (report.getBool('resolved')) throw new BadRequestError('This report has already been reviewed.');
    if (body.hide) {
      const target = app.findRecordById('studio_' + subject + 's', report.getString(subject));
      target.set('blocked', true);
      app.save(target);
    }
    report.set('resolved', true);
    report.set('decision', body.hide ? 'hide' : 'dismiss');
    report.set('reviewer', e.auth.id);
    app.save(report);
  });
  return e.json(200, { resolved: true });
}, $apis.requireAuth('users'));
