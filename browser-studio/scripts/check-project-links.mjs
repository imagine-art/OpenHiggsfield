// Local storyboard links are snapshots. This check does not claim account access or revocation.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';

const original = 'Summer #18 + 海';
const image = join(root, 'apps/web/public/reel/amber-dunes.jpg');
const button = (page, name) => page.getByRole('button', { name, exact:true });

// Observe the files kept by the UI. Never inject data into either profile.
const read = page => page.evaluate(async () => {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('openhiggsfield');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    const rows = name => new Promise((resolve,reject) => {
      const request = db.transaction(name).objectStore(name).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const projects = await rows('projects');
    const files = (await rows('assets')).map(({id, blob}) => [id, blob.size]);
    return { projects, files };
  } finally { db.close() }
});

await checkBrowser(async ({page, width, mobile, base, goto, browser, capture, write}) => {
  const sender = await browser.newPage({viewport:page.viewportSize(), isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce'});
  sender.setDefaultTimeout(12000);
  const errors=[];
  sender.on('pageerror', e => errors.push(e.message));
  sender.on('response', r => {if (r.status()>=400) errors.push(r.status())});
  for (const tab of [sender,page]) await tab.route('**/*',route=>{
    const request = route.request();
    if (request.url().startsWith(base) && ['GET','HEAD'].includes(request.method())) return route.continue();
    errors.push('Unexpected network request');
    return route.abort();
  });

  try {
    await sender.goto(base+'#/cinema');
    await sender.locator('.cine-home').getByRole('button',{name:'New project'}).click();
    await sender.getByLabel('Film title').fill(original);
    await button(sender,'Add one shot').click();
    await button(sender,'Use my own file').click();
    await sender.getByRole('dialog').locator('input[type=file]').setInputFiles(image);
    await sender.waitForFunction(()=>document.querySelector('.board-frame img')?.naturalWidth>0);
    await sender.goto(base+'#/community/projects');
    const sharing = sender.getByRole('region',{name:'Project sharing'});
    await sharing.getByText(/cannot revoke/).waitFor();
    await button(sender,'Create remix link').click();
    const url = new URL(await sender.getByLabel('Remix link').inputValue());
    assert.equal(url.origin+url.pathname,base);
    assert.equal(url.search,'');
    assert(url.hash.startsWith('#/community?remix='));
    const raw = new URLSearchParams(url.hash.split('?')[1]).get('remix');
    const body = JSON.parse(raw);
    assert.equal(body.title,original);
    assert.equal(body.shots.length,1);
    const initial = await read(sender);
    assert.equal(initial.files.length,1);
    assert.equal(initial.projects.length,1);
    const first=initial.projects[0];
    assert.equal(first.shots[0].imageId,initial.files[0][0]);
    for(const fragment of [first.id,first.shots[0].id,first.shots[0].imageId,'data:image/','imageId','videoId','guideId','extras'])
      assert(!raw.includes(fragment));
    await sharing.getByText(/local server/).waitFor();
    assert.equal(await sender.evaluate(()=>document.documentElement.scrollWidth),width);

    await goto('#/library');
    await page.getByLabel('Library files').waitFor({state:'attached'});
    const empty={projects:[],files:[]};
    assert.deepEqual(await read(page),empty);
    await goto('#/community?remix=%7B');
    await page.getByRole('alert').filter({hasText:'invalid or incomplete'}).waitFor();
    assert.equal(await button(page,'Remix in Cinema Studio').count(),0);
    assert.deepEqual(await read(page),empty);
    await goto(url.hash);
    const preview = page.locator('.com-share .com-preview');
    await preview.getByRole('heading',{name:original,exact:true}).waitFor();
    await capture('link-preview');
    await preview.getByRole('link',{name:'Dismiss'}).click();
    await preview.waitFor({state:'detached'});
    assert.deepEqual(await read(page),empty);

    await goto(url.hash);
    await preview.getByRole('button',{name:'Remix in Cinema Studio'}).click();
    const title=page.getByLabel('Film title');
    await title.waitFor();
    assert.equal(await title.inputValue(),'Remix of '+original);
    const copy=await read(page);
    assert.equal(copy.projects.length,1);
    assert.equal(copy.files.length,0);
    assert.notEqual(copy.projects[0].id,first.id);
    assert.notEqual(copy.projects[0].shots[0].id,first.shots[0].id);
    assert.equal(copy.projects[0].shots[0].imageId,undefined);
    await title.fill('Recipient study');
    await title.blur();
    assert.equal((await read(page)).projects[0].title,'Recipient study');
    await page.reload();
    await title.waitFor();
    assert.equal(await title.inputValue(),'Recipient study');
    await capture('link-remix');
    assert.deepEqual(await read(sender),initial);
    await goto(url.hash);
    await preview.getByRole('heading',{name:original,exact:true}).waitFor();
    assert.equal((await read(page)).projects.length,1);
    assert.deepEqual(errors,[]);
    await write('project-links',{width,profiles:2,mediaInSender:initial.files.length,mediaInReceiver:copy.files.length,
      snapshotBytes:Buffer.byteLength(raw),reviewBeforeSave:true,dismissedWithoutSave:true,invalidRefused:true,
      independentEditReopened:true,originalUnchanged:true,linkStillReadable:true,
      limitations:'Anyone with the link can read or remix the snapshot. No account permissions or revocation.'});
    console.log('Storyboard snapshot passed at',width,'pixels. Account controls unavailable.');
  } finally { await sender.close() }
});
