// Check user actions on a fresh project subpath. The shared harness blocks external traffic.
// With --run, save measurements and screenshots of this studio only. Otherwise verify them offline.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';
import { downloadButton } from './editor-output.mjs';

const flows = {
  generate: 'camera',
  canvas: 'connections',
  'mangaka-intro': 'page',
  'anime-studio': 'shots',
  'original-series': 'episodes',
  'short-drama': 'shots',
  'storyboard-generator': 'storyboard',
  'ai-motion-design': 'still',
  'ai-motion-designer': 'still',
};
const folder = join(root, 'docs/visual-apps');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const [flag, ...ids] = process.argv.slice(2);
assert(!flag || flag === '--run');
const paths = ids.length ? ids : Object.keys(flows);
for (const id of paths) assert(Object.hasOwn(flows,id));
const bounds = el => {
  const r = el.getBoundingClientRect();
  return [r.x, r.y, r.width, r.height, parseFloat(getComputedStyle(el).fontSize)].map(Math.round);
};

function verify(id, row) {
  assert.equal(row.route, '#/' + id);
  assert.equal(row.flow, flows[id]);
  assert(row.controls >= 3);
  for (const [x,,w,h] of [row.title, row.action]) {
    assert(x >= -1 && w > 8 && h > 8 && x + w <= row.width + 1, id + ' clipped title or action');
  }
  const data = row.check;
  switch (row.flow) {
    case 'camera':
      assert.equal(data.pose,'walk');
      assert.equal(data.shots,1);
      assert.deepEqual(data.edges,['The Signal','The Quarry']);
      assert.deepEqual(row.title,row.width===390?[69,217,308,27,23]:[542,319,592,36,40]);
      assert.deepEqual(row.poster.slice(0,4),row.width===390?[161,105,124,70]:[699,118,277,156]);
      assert.deepEqual(row.dock.slice(0,4),row.width===390?[145,281,232,176]:[476,393,800,176]);
      break;
    case 'connections':
      assert.equal(data.nodes,3);
      assert.deepEqual(data.sequence,['Disconnected','2. Make speech']);
      assert.deepEqual(row.title,row.width===390?[25,155,341,68,32]:[509,163,423,80,40]);
      assert.deepEqual(row.tabs,row.width===390?[[16,386,99,32],[144,386,159,32]]:[[128,402,99,32],[256,402,159,32]]);
      assert.deepEqual(row.hero.slice(0,4),row.width===390?[16,52,358,334]:[16,52,1408,350]);
      break;
    case 'page': {
      const mobile=row.width===390;
      assert.deepEqual(row.title,mobile?[49,148,292,101,16]:[574,100,292,101,16]);
      assert.deepEqual(row.action,mobile?[28,325,165,40,14]:[553,261,165,40,14]);
      assert.deepEqual(row.arrange,mobile?[205,325,157,40]:[730,261,157,40]);
      assert.deepEqual(row.summary,mobile?[16,265,358,36]:[320,217,800,20]);
      assert.deepEqual(row.strip,mobile?[0,405,390,386]:[0,341,1440,722]);
      assert.deepEqual(row.first,mobile?[16,406,57,384]:[64,342,99,720]);
      assert.deepEqual(data.edges,['Neon street','Ocean at dawn']);
      assert.deepEqual(data.png,[1200,1680]);
      assert(data.rtl && data.protected);
      break;
    }
    case 'shots': {
      const drama = id==='short-drama';
      if (drama) {
        const phone = row.width===390;
        assert.deepEqual(row.hero, phone?[0,52,390,527]:[0,52,1440,463]);
        assert.deepEqual(row.summary,phone?[20,471,350,36]:[573,224,294,40]);
        assert.deepEqual(row.importer,phone?[41,539,144,40]:[440,288,560,159]);
        assert.deepEqual(row.action.slice(0,4),phone?[191,539,158,40]:[802,471,139,32]);
        if (phone) assert.deepEqual(row.scene,[20,72,350,263]);
        else assert.deepEqual(row.shortcuts,[[499,471,164,32],[669,471,128,32]]);
        assert.equal(data.imported,'Red dusk');
      }
      assert.equal(data.shots,drama?4:3);
      assert.equal(data.ratio,drama?'9:16':'16:9');
      break;
    }
    case 'episodes': assert.equal(data.title,'Estuary'); assert.equal(data.episodes,2); break;
    case 'storyboard':
      assert.deepEqual(row.title,row.width===390?[16,84,358,108,27]:[293,212,854,144,64]);
      assert.deepEqual(row.action,row.width===390?[89,300,212,48,14]:[607,432,226,60,16]);
      assert.deepEqual(row.figure,row.width===390?[16,396,358,239]:[224,572,992,661]);
      assert.deepEqual(row.summary,row.width===390?[16,208,358,60]:[221,372,999,20]);
      assert(data.focused);
      assert.equal(data.shots,2);
      assert.equal(data.title,'The last boat');
      assert(data.csv);
      break;
    case 'still': {
      const mobile=row.width===390;
      if (id==='ai-motion-designer') {
        assert.deepEqual(row.title,mobile?[63,336,263,96,40]:[333,295,774,72,72]);
        assert.deepEqual(row.summary,mobile?[63,448,263,60]:[470,383,500,48]);
        assert.deepEqual(row.action,mobile?[137,532,116,48,16]:[662,463,116,48,16]);
        assert.deepEqual(row.timeline,mobile?[114,760,162,44]:[639,812,162,44]);
        assert(data.timeline);
      } else {
        assert.deepEqual(row.title,mobile?[72,168,246,36,28]:[512,168,416,56,48]);
        assert.deepEqual(row.summary,mobile?[16,224,358,48]:[170,244,1100,26]);
        assert.deepEqual(row.action,mobile?[83,292,224,40,14]:[601,290,238,52,16]);
        assert.deepEqual(row.preview,mobile?[16,404,358,177]:[96,414,1248,616]);
      }
      assert(data.focused);
      assert.deepEqual(data.png,[1280,720]);
      assert.equal(data.fps,'30');
      break;
    }
    default: assert.fail(id);
  }
}

async function review({page, width, goto, button, link}, id) {
  const file = key => join(folder, id + '-' + width + key);
  const field = name => page.getByLabel(name,{exact:true});
  const box = name => page.getByRole('textbox',{name,exact:true});
  const menu = name => page.getByRole('combobox',{name,exact:true});
  const tab = name => page.getByRole('tab',{name,exact:true});
  const heading = page.locator('main h1').first();
  const shotCount = () => page.locator('.shots button[aria-pressed]').count();
  const flow = flows[id];
  await goto('#/'+id);
  await heading.waitFor();
  const action = {
    camera: page.locator('.cine-home').getByRole('button',{name:'New project'}),
    connections: button('New canvas'),
    page: button('Edit this book'),
    shots: link('Import script or edit episodes'),
    episodes: button('Add episode'),
    storyboard: button('Start a storyboard'),
    still: button('Edit title'),
  }[flow];
  await action.waitFor();
  const capture = async key => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(210);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width,id + ' overflow');
    return digest(await page.screenshot({path:file(key+'.jpg'),quality:83,animations:'disabled'}));
  };
  await page.evaluate(() => window.scrollTo(0,0));
  const initial = await capture('');
  const row = {
    route:'#/'+id, width, flow, initial,
    action: await action.evaluate(bounds), title: await heading.evaluate(bounds),
    controls: await page.locator('main button:visible, main a:visible, main input:visible, main textarea:visible').count()
  };
  if (flow === 'camera') {
    const posters = page.locator('.posters button');
    assert.equal(await posters.count(),7);
    row.poster=await posters.nth(3).evaluate(bounds);
    row.dock=await page.locator('.cine-dock .dock').evaluate(bounds);
    const reachable = async poster => {
      await poster.focus();
      await poster.scrollIntoViewIfNeeded();
      assert(await poster.evaluate(el=>{
        const box=el.getBoundingClientRect();
        const x=box.x+box.width/2, y=box.y+box.height/2;
        return el.matches(':focus') && el.contains(document.elementFromPoint(x,y));
      }));
      await poster.click();
    };
    await reachable(posters.last());
    const last = await page.locator('.cine-dock textarea').inputValue();
    await reachable(posters.first());
    const first = await field('Film title').inputValue();
    await goto('#/generate');
    await tab('Video').click();
    assert.equal(await tab('Video').getAttribute('aria-selected'),'true');
    await tab('Image').click();
    await action.click();
    await field('Film title').fill('Forest approach');
    await button('Add one shot').click();
    await button('Block in 3D').click();
    await field('View through camera').waitFor();
    await field('Pose').selectOption('walk');
    row.check={pose:await field('Pose').inputValue(),shots:await shotCount(),edges:[first,last]};
  } else if (flow === 'connections') {
    row.hero=await page.locator('.canvas-hero').evaluate(bounds);
    row.tabs=await page.locator('.canvas-tools [role=tab]').evaluateAll(items=>items.map(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return [x,y,width,height].map(Math.round);
    }));
    await field('Find a canvas').fill('voiceover');
    await page.getByRole('button',{name:/Local voiceover/}).click();
    await field('Name').fill('Coastal notes');
    await page.getByRole('textbox',{name:'Prompt',exact:true}).fill('A ferry departs from the pier.');
    await button('Edit connections').click();
    const port=field('3. Voice level · Speech');
    await port.selectOption({index:0});
    await button('Done').click();
    await page.waitForTimeout(650);
    await page.reload();
    assert.equal(await field('Name').inputValue(),'Coastal notes');
    await button('Edit connections').click();
    const current = () => port.locator('option:checked').textContent();
    const before = await current();
    await port.selectOption({index:1});
    row.check={nodes:await page.locator('article[data-box]').count(),sequence:[before,await current()]};
  } else if (flow === 'page') {
    const backgrounds=page.getByRole('group',{name:'Panel backgrounds'});
    const choices=backgrounds.getByRole('button');
    assert.equal(await choices.count(),13);
    row.strip=(await backgrounds.evaluate(bounds)).slice(0,4);
    row.first=(await choices.first().evaluate(bounds)).slice(0,4);
    row.arrange=(await button('Layout options').evaluate(bounds)).slice(0,4);
    row.summary=(await page.locator('.comic-intro p').evaluate(bounds)).slice(0,4);
    const ensureFocus = control => control.evaluate(el=>new Promise((resolve,reject)=>{
      const until=performance.now()+2000;
      const frame=()=>{
        const box=el.getBoundingClientRect();
        if(document.activeElement===el && box.top>=0 && box.bottom<=innerHeight)resolve();
        else if(performance.now()>until)reject(Error('Editor is out of reach'));
        else requestAnimationFrame(frame);
      };
      frame();
    }));
    await button('Layout options').click();
    await ensureFocus(menu('Panel arrangement'));
    await menu('Panel arrangement').selectOption('grid');
    const edges=[];
    for (const choice of [choices.last(),choices.first()]) {
      await choice.focus();
      await choice.click();
      await ensureFocus(box('Background cue'));
      edges.unshift(await box('Background cue').inputValue());
    }
    await action.click();
    await ensureFocus(box('Book title'));
    await box('Book title').fill('The bright shore');
    await tab('Right to left').click();
    await button('Panel 2').click();
    await tab('Dialogue').click();
    await box('Dialogue').fill('The tide is in.');
    await page.locator('.comic-preview[aria-busy=false]').waitFor();
    const png=await downloadButton(page,button('Page PNG'),30000);
    assert.equal(png.toString('ascii',1,4),'PNG');
    await tab('Picture').click();
    await button('Choose panel picture').click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles({name:'own-page.png',mimeType:'image/png',buffer:png});
    await button('Use 3D background').waitFor();
    const protectedScene=await choices.first().isDisabled()&&await choices.last().isDisabled();
    await button('Use 3D background').click();
    await box('Background cue').waitFor();
    assert(await choices.first().isEnabled());
    row.check={edges,protected:protectedScene,rtl:await tab('Right to left').getAttribute('aria-selected')==='true',png:[png.readUInt32BE(16),png.readUInt32BE(20)]};
  } else if (flow === 'shots') {
    const drama = id==='short-drama';
    let imported;
    if (drama) {
      const importer=link('Import a script');
      row.hero=(await page.locator('.drama-entry').evaluate(bounds)).slice(0,4);
      row.summary=(await page.locator('.drama-entry p').evaluate(bounds)).slice(0,4);
      row.importer=(await importer.evaluate(bounds)).slice(0,4);
      if (width===390) row.scene=(await page.locator('.drama-scene').evaluate(bounds)).slice(0,4);
      else {
        const shortcuts=['Choose a format','Plan a scene'];
        row.shortcuts=await Promise.all(shortcuts.map(async name=>(await button(name).evaluate(bounds)).slice(0,4)));
        for (const name of shortcuts) {
          await button(name).click();
          assert(await page.locator(name==='Plan a scene'?'.studio-form input':'.format[aria-pressed=true]').first().evaluate(el=>document.activeElement===el));
        }
      }
      await importer.click();
      const input=field('Open script');
      await input.waitFor();
      assert.equal(await tab('Script').getAttribute('aria-selected'),'true');
      await page.waitForFunction(()=>document.activeElement?.getAttribute('type')==='file');
      const source='Title: Red dusk\n\nEXT. RIVER BANK - DUSK\n\nThe bell rings.';
      await input.setInputFiles({name:'river.fountain',mimeType:'text/plain',buffer:Buffer.from(source)});
      await page.waitForFunction(source=>document.querySelector('.series textarea')?.value===source,source);
      page.once('dialog',dialog=>dialog.accept());
      await button('Import episodes').click();
      imported=await box('Series name').inputValue();
      await goto('#/'+id);
    }
    await field(drama?'Lead':'Hero').fill('Nora the ferryman');
    await page.locator('.format').last().click();
    await button('Build the shot list').click();
    assert.match(await field('Film title').inputValue(),/Nora the ferryman/);
    const shots=await shotCount();
    await goto('#/'+id);
    await action.click();
    await tab('Style').click();
    const ratio=drama?'9:16':'16:9';
    assert.equal(await tab(ratio).getAttribute('aria-selected'),'true');
    row.check={shots,ratio,imported};
  } else if (flow === 'episodes') {
    await tab('Script').click();
    await box('Source script').fill('Title: Estuary\n\nEXT. SALT MARSH - DAWN\n\nA bell rings.');
    page.once('dialog', dialog => dialog.accept());
    await button('Import episodes').click();
    assert.equal(await menu('Episode').locator('option').count(), 1);
    assert.equal(await box('Series name').inputValue(), 'Estuary');
    await action.click();
    await box('Episode title').fill('Morning crossing');
    await button('Earlier').click();
    assert.equal(await menu('Episode').inputValue(),'0');
    assert.equal(await box('Episode title').inputValue(),'Morning crossing');
    row.check={title:await box('Series name').inputValue(),episodes:await menu('Episode').locator('option').count()};
  } else if (flow === 'storyboard') {
    row.summary=(await page.locator('.story-intro p').evaluate(bounds)).slice(0,4);
    row.figure=(await page.locator('.story-intro figure').evaluate(bounds)).slice(0,4);
    await action.click();
    const focused=await box('Story or script').evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return document.activeElement===el && rect.top>=0 && rect.bottom<=window.innerHeight;
    });
    await tab('Manual').click();
    await box('One frame per line').fill('A bell rings.\nThe ferry leaves.');
    await button('Create storyboard').click();
    await box('Project title').fill('The last boat');
    await field('Seconds 2').selectOption('5');
    const csv = (await downloadButton(page,button('Export shot list'))).toString();
    await button('Open in Cinema Studio').click();
    row.check={focused,title:await field('Film title').inputValue(),shots:await shotCount(),csv:csv.includes('A bell rings.')&&csv.includes('The ferry leaves.')};
  } else {
    row.summary=(await page.locator('.md-intro p').evaluate(bounds)).slice(0,4);
    const focusVisible = async control=>control.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return document.activeElement===el && rect.top>=0 && rect.bottom<=window.innerHeight;
    });
    const cursor = field('Preview position');
    let timeline;
    if (id==='ai-motion-designer') {
      const jump=button('Inspect timeline ↓');
      row.timeline=(await jump.evaluate(bounds)).slice(0,4);
      await jump.click();
      await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Preview position');
      timeline=await focusVisible(cursor);
    } else row.preview=(await page.locator('.md-example').evaluate(bounds)).slice(0,4);
    await action.click();
    await page.waitForFunction(()=>document.activeElement?.tagName==='TEXTAREA');
    const focused=await focusVisible(box('Headline'));
    await box('Headline').fill(id.endsWith('designer')?'The evening tide':'Coastal route');
    await tab('16:9').click();
    await menu('Frame rate').selectOption('30');
    await cursor.press('Home');
    await button('Next frame').click();
    assert.equal(await cursor.inputValue(),'1');
    const png=await downloadButton(page,button('Save frame'));
    assert.equal(png.toString('ascii',1,4),'PNG');
    const saved=page.locator('.toast').filter({hasText:'Saved to your library.'});
    await saved.getByRole('button',{name:'Dismiss'}).click();
    row.check={focused,timeline,png:[png.readUInt32BE(16),png.readUInt32BE(20)],fps:await menu('Frame rate').inputValue()};
  }
  row.result=await capture('-action');
  assert.notEqual(row.initial,row.result);
  if (flow==='page') {
    const dismissed=page.locator('.toast').filter({hasText:'Page saved to Library.'});
    if(await dismissed.isVisible()) await dismissed.getByRole('button',{name:'Dismiss'}).click();
  }
  verify(id,row);
  await writeFile(file('.json'),JSON.stringify(row,null,2)+'\n');
}

if (flag) {
  await mkdir(folder,{recursive:true});
  const failures=[];
  await checkBrowser(async context=>{
    for (const id of paths) {
      try {
        await review(context,id);
        console.log(context.width,id,'passed');
      } catch (e) {
        console.error(context.width,id,e.message.slice(0,240),e.stack.split('\n').find(s=>s.includes('check-visual-apps')));
        failures.push(id);
        await context.page.keyboard.press('Escape');
      }
    }
  });
  assert.deepEqual(failures,[]);
}
for(const width of [1440,390]) for (const id of paths) {
  const file = key => join(folder,id+'-'+width+key);
  const row=JSON.parse(await readFile(file('.json'),'utf8'));
  assert.equal(row.width,width);
  verify(id,row);
  for(const [suffix,key] of [['','initial'],['-action','result']]) {
    const snapshot = await readFile(file(suffix+'.jpg'));
    assert(snapshot.length>4000);
    assert.equal(row[key],digest(snapshot));
  }
}
console.log('Checked '+paths.length+' visual routes at two sizes.');
