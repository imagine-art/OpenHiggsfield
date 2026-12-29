// Exercise the Studio tools index using original local media. No consent, room,
// inference, training or provider submission is part of this check.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {checkBrowser,root} from './check-browser.mjs';

const photo=join(root,'docs/local-runs/image.png');
const clip=join(root,'apps/web/public/reel/after-hours.mp4');
const voice=join(root,'docs/local-runs/speech.wav');
const destinations=[
  ['Train a LoRA','image?advanced=1'],['Local lip sync','video/lip-sync'],
  ['Smoother video','video/edit'],['SDR to HDR','video/edit'],
  ['Translate a video','audio/translate'],['Write together','cinema'],
  ['Contests','contests'],['Languages','languages']
];
await checkBrowser(async({page,base,goto,width,mobile,route,capture,write,button})=>{
  page.setDefaultNavigationTimeout(30000);
  const refused=[];
  await page.route('**/*',reply=>{
    const request=reply.request();
    if(request.url().startsWith(base)&&['GET','HEAD'].includes(request.method()))return reply.continue();
    refused.push(request.method());
    return reply.abort();
  });
  const upload=async(label,path)=>{
    await page.locator('.slot-ask').filter({hasText:label}).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(path);
    await page.getByRole('dialog').waitFor({state:'hidden'});
  };
  const info={width,checks:[],requestsSentToProviders:0};
  const go=async n=>{
    const [name,path]=destinations[n];
    await goto('#/todo');
    const cards=page.locator('main a.panel');
    await cards.nth(7).waitFor();
    assert.equal(await cards.count(),8);
    const link=cards.nth(n);
    assert.equal((await link.locator('h2').textContent()).trim(),name+' ↗');
    assert.equal(await link.getAttribute('href'),'#/'+path);
    if(n===0)await capture('tools');
    if(n===7){await link.scrollIntoViewIfNeeded();await capture('tools-end')}
    if(mobile)await link.tap();else await link.click();
    await route('#/'+path);
    info.checks.push({name,path});
  };

  await go(0);
  await button('Train a LoRA').click();
  const modal=page.getByRole('dialog');
  await modal.locator('input[type=file]').setInputFiles(photo);
  await modal.getByPlaceholder('sunlit-ceramics').fill('sunlit-kettle');
  const training=modal.getByRole('button',{name:/Train on 1 picture/});
  await training.waitFor();
  assert(await training.isDisabled());
  assert.equal(await modal.getByRole('checkbox').isChecked(),false);

  await go(1);
  await page.getByRole('heading',{name:'Lip sync',exact:true}).waitFor();
  await upload('Add portrait',join(root,'apps/web/public/reel/headshot.jpg'));
  await upload('Recording',voice);
  await page.waitForFunction(()=>document.querySelector('.portrait-grid audio')?.readyState>=1);
  info.recordingSeconds=await page.locator('.portrait-grid audio').evaluate(audio=>audio.duration);
  assert(info.recordingSeconds>3 && info.recordingSeconds<4);
  await page.getByLabel('Lip sync duration').selectOption('8');
  await page.getByRole('alert').filter({hasText:'too short'}).waitFor();
  assert(await button('Animate portrait locally').isDisabled());
  await capture('tools-recording');

  for(const [n,mode] of [[2,'60'],[3,'hdr']]){
    await go(n);
    await upload('Your clip',clip);
    const format=page.locator('select').filter({has:page.locator('option[value=hdr]')});
    await format.selectOption(mode);
    assert.equal(await format.inputValue(),mode);
    assert(await button('Convert locally').isEnabled());
  }
  await go(4);
  await upload('Original clip',clip);
  await upload('New recording',voice);
  assert(await button('Replace audio locally').isEnabled());
  await button('Replace audio locally').scrollIntoViewIfNeeded();
  await capture('tools-dub');

  await go(5);
  await page.getByLabel('Room code').fill('incomplete');
  assert(await button('Join room').isDisabled());
  await button('Start room').waitFor();
  await go(6);
  const text='Tell a story with a single table and one window.';
  await page.getByPlaceholder('Tell a story in a single shot').fill(text);
  await page.getByLabel('Judges').fill('3');
  const future=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,16);
  await page.getByLabel('Entries close').fill(future(2));
  await page.getByLabel('Voting closes').fill(future(3));
  await button('Create contest').click();
  await page.getByRole('heading',{name:text,exact:true}).waitFor();
  await page.reload();
  await page.getByRole('heading',{name:text,exact:true}).waitFor();
  info.contestRestored=true;
  await go(7);
  for(const [label,lang] of [['Español','es'],['العربية','ar'],['English','en']]){
    await button(label).click();
    await page.waitForFunction(code=>document.documentElement.lang===code,lang);
    assert.equal(await page.evaluate(()=>document.documentElement.dir),lang==='ar'?'rtl':'ltr');
  }
  info.languages=['es','ar','en'];
  assert.deepEqual(refused,[]);
  await write('tools',info);
  console.log('All eight Studio tools links accepted local inputs at',width);
});
