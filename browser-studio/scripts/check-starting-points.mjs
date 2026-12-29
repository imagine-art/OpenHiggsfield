import {checkBrowser} from './check-browser.mjs';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {ideas,destination} from '../apps/web/src/features/ideas/briefs.ts';

const dir='docs/starting-points/';
const hash=async name=>createHash('sha256').update(await readFile(name)).digest('hex');
const sources=['index.tsx','ideas.css','briefs.ts','slides.tsx'];
const stamp=await Promise.all(sources.map(name=>hash('apps/web/src/features/ideas/'+name)));
stamp.push(await hash('apps/web/src/features/upscale/index.tsx'),await hash('apps/web/src/kit/video-create.ts'),await hash('apps/web/src/kit/idea-routes.ts'));
const measurements=dir+'measurement.json';
const bounds=JSON.parse(await readFile(measurements,'utf8'));
stamp.push(await hash(measurements));
assert.deepEqual(Object.keys(bounds),ideas.map(i=>i.slug));
const measure=el=>{
  const box=node=>{if(!node)return null;const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)};
  const first=el.querySelector('.ideas-intro>.ideas-go,.ideas-intro>.ideas-compose');
  return {h:box(el.querySelector('h1')),section:box(el.querySelector('.ideas-detail h2')),a:box(first),overflow:document.documentElement.scrollWidth-innerWidth,
    inline:box(el.querySelector('.ideas-inline')),p:box(first.querySelector('textarea')),attachment:box(first.querySelector('[aria-label="Library source"]')),
    submit:box(first.querySelector('.ideas-compose>div>button:last-child')),
    controls:Array.from(el.querySelectorAll('.ideas-compose>div>button,.ideas-compose>div>select'),item=>[item.getAttribute('aria-label')||item.innerText,...box(item)]),
  };
};
const handoff=item=>item.slug==='ai-video-upscaler'?'upscale?kind=video':destination(item);
const run=process.argv[2]==='--run';
const key=process.argv[3];
const requested=key?ideas.filter(i=>i.slug===key):ideas;
assert(requested.length);
const proof=dir+'review.json';
const byName=(slug,w)=>dir+slug.replaceAll('/','-')+'-'+w+'.jpg';
if (run){
  const rows=[];
  await mkdir(dir,{recursive:true});
  await checkBrowser(async({page,goto,width,route,base})=>{
    const blocked=[];
    await page.route('**/*',request=>{
      const r=request.request();
      if(r.url().startsWith(base)&&['GET','HEAD'].includes(r.method()))return request.fallback();
      blocked.push(r.method());
      return request.abort();
    });
    for(const item of requested) {
      await goto('#/'+item.slug);
      const root=page.locator('[data-idea="'+item.slug+'"]');
      await root.waitFor();
      await page.evaluate(async()=>{
        await document.fonts.ready;
        // Give the local illustration and resize observers time to settle.
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      });
      const rect=await root.evaluate(measure);
      assert.equal((await root.locator('h1').innerText()).trim(),item.title);
      assert.deepEqual(await root.locator('.ideas-detail nav a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
        [1,2,3].map(i=>'#/ideas/'+ideas[(i+ideas.indexOf(item))%ideas.length].slug));
      assert.equal(await root.locator('.ideas-detail>a').getAttribute('href'),'#/ideas');
      const m=width===390?item.mobile:item.desktop;
      const expected=item.intro?m.slice(5,9):[(width-m[4])/2,m[3],m[4],m[5]];
      const diff=expected.map((value,i)=>Math.round(rect.a[i]-value));
      const name=byName(item.slug,width);
      await page.screenshot({path:name,quality:76,animations:'disabled'});
      const record={slug:item.slug,width,diff,expected,...rect,sha:await hash(name)};
      if(rect.overflow||diff.some(d=>Math.abs(d)>2))console.log("bounds",item.slug,width,rect.overflow,diff.join(','));
      const target=handoff(item);
      await root.locator('.ideas-more').click();
      await page.waitForFunction(()=>document.getElementById('explore').getBoundingClientRect().y<innerHeight);
      record.explored=true;
      if (item.to) {
        const link=root.locator('.ideas-go');
        assert.equal(await link.getAttribute('href'),'#/'+target);
        await link.click();
        await route('#/'+target);
        if(item.to==='upscale'){
          const tab=item.slug==='ai-video-upscaler'?'Clip':'Picture';
          const kind=page.getByRole('tablist',{name:'Kind'}).getByRole('tab',{name:tab,exact:true});
          await kind.waitFor();
          assert.equal(await kind.getAttribute('aria-selected'),'true',item.slug);
          record.kind=tab;
        }
        record.link=target;
      } else if (item.slug==='ai-presentation-maker') {
        await root.getByLabel('Slide outline').fill('A short briefing\nFirst point\n\nPlan\nNext point');
        await root.getByRole('button',{name:'Present',exact:true}).click();
        const popup=page.getByRole('dialog');
        await popup.getByRole('button',{name:'Next slide'}).click();
        await popup.getByText('Next point',{exact:true}).waitFor();
        await popup.getByRole('button',{name:'Edit',exact:true}).click();
        record.link='slides';
      } else {
        const link=root.locator('.ideas-go');
        const inline=root.locator('.ideas-inline');
        if(item.slug==='gpt-image-2.5')await inline.fill('The first plan for a night swim');
        if(await link.count()){
          await link.click();
          await page.waitForFunction(()=>document.activeElement===document.querySelector('.ideas-compose textarea'));
          record.focused=true;
        }
        const form=root.getByRole('form');
        if(item.slug==='gpt-image-2.5'){
          assert.equal(await form.getByLabel('Prompt').inputValue(),'The first plan for a night swim');
          record.inlineKept=true;
        }
        await form.getByRole('button',{name:'Example'}).click();
        const box=form.getByLabel('Prompt');
        assert.equal(await box.inputValue(),item.example);
        const fields={};
        for(const [name,param] of [['Model','model'],['Aspect','aspect'],['Duration','duration']]){
          const select=form.getByLabel(name,{exact:true});
          if(!(await select.count()))continue;
          const values=await select.locator('option').evaluateAll(options=>options.map(o=>o.value));
          const value=values.find(v=>v!==values[0])??values[0];
          if(value){
            await select.selectOption(value);
            fields[param]=await select.inputValue();
          }
        }
        const text='A hand-painted boat & two white birds';
        await box.fill(text);
        if(item.slug==='gpt-image-2.5')assert.equal(await inline.inputValue(),text);
        await form.getByRole('button',{name:'Review'}).click();
        await page.waitForFunction(t=>location.hash.startsWith('#/'+t+'?'),target);
        const actual=await page.evaluate(()=>location.hash);
        await route(actual);
        const params=new URLSearchParams(actual.split('?')[1]);
        assert.equal(params.get('prompt'),text);
        for(const [name,value] of Object.entries(fields))assert.equal(params.get(name),value,item.slug+' '+name);
        record.fields=fields;
        record.handoff=Object.fromEntries(params);
        record.link=target;
      }
      assert.deepEqual(blocked,[]);
      rows.push(record);
    }
  });
  if(!key)await writeFile(proof,JSON.stringify({rows,stamp},null,2)+'\n');
}
if(!run || !key) {
  const saved=JSON.parse(await readFile(proof,'utf8'));
  assert.deepEqual(saved.stamp,stamp);
  assert.equal(saved.rows.length,ideas.length*2);
  for(const item of requested)for(const width of [390,1440]){
    const row=saved.rows.find(r=>r.width===width && r.slug===item.slug);
    const note=item.slug+' at '+width;
    assert.equal(row.link,item.slug==='ai-presentation-maker'?'slides':handoff(item));
    assert.equal(row.explored,true,note);
    if(item.to==='upscale')assert.equal(row.kind,item.slug==='ai-video-upscaler'?'Clip':'Picture',note);
    const ref=bounds[item.slug][width];
    const close=(actual,expected,label)=>{
      assert.equal(actual?.length,4,note+' missing '+label);
      assert.ok(actual.every((v,i)=>Number.isFinite(v)&&Math.abs(v-expected[i])<=2),
        note+' '+label+' '+actual+' expected '+expected);
    };
    if(ref.heading)close(row.h,ref.heading,'heading');
    else {
      // The public intro uses a visual title with no semantic h1.
      assert.equal(item.slug,'seedance/2-5');
      close(row.h,(width===390?item.mobile:item.desktop).slice(0,4),'intro heading');
      close(row.section,ref.section,'first article heading');
    }
    close(row.a,ref.action,'action');
    if(ref.inline) {
      close(row.inline,ref.inline,'inline draft');
      assert.ok(row.inlineKept,note);
    }
    if(ref.prompt) {
      close(row.p,ref.prompt,'prompt');
      close(row.submit,ref.submit,'review');
      if(item.slug!=='ai-presentation-maker')close(row.attachment,ref.attachment,'library');
    }
    for (const [label,x,,w,h] of row.controls) {
      assert.ok(label&&w>=30&&h>=30&&x>=-1&&x+w<=width+1,note+' clipped '+label);
    }
    if(!item.to && item.slug!=='ai-presentation-maker'){
      if(item.intro&&item.desktop[7]<600)assert.equal(row.focused,true,note);
      assert.equal(row.handoff.prompt,'A hand-painted boat & two white birds',note);
      const fields=item.mode==='edit'?[]:item.mode==='video'?['model','aspect','duration']:['model','aspect'];
      assert.deepEqual(Object.keys(row.fields),fields,note);
      for(const field of fields)assert.ok(row.fields[field]&&row.fields[field]===row.handoff[field],note+' '+field);
      for(const label of ['Library source','Example','Review'])assert.ok(row.controls.some(c=>c[0]===label),note+' '+label);
    }
    assert.equal(row.overflow,0);
    assert.equal(row.sha,await hash(byName(item.slug,width)));
    assert((await stat(byName(item.slug,width))).size>2800);
    assert(row.diff.every(n=>Math.abs(n)<=2),item.slug+' action '+row.diff);
  }
  console.log(requested.length+(requested.length===1?' starting point':' starting points')+' checked twice.');
}
