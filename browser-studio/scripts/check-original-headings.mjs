// Use the local production build and its sample photo. Never submit a generation.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {checkBrowser, root} from './check-browser.mjs';

await checkBrowser(async ({page, width, mobile, goto, route, capture, write, button, link})=>{
  const heights={};
  const measure=async (key,element,text)=>{
    await element.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const box=await element.evaluate(el=>{
      const {left,right,height}=el.getBoundingClientRect();
      return {left,right,height:Math.round(height),text:el.innerText.replace(/\s+/g,' ').toLowerCase()};
    });
    assert.ok(box.left>=0 && box.right<=width && box.height>0,key+' outside page');
    if(text)assert.equal(box.text,text.toLowerCase());
    heights[key]=box.height;
  };
  const belowHeader=async (element,header)=>{
    const bar=await page.locator(header).boundingBox();
    await element.evaluate((el,y)=>window.scrollBy(0,el.getBoundingClientRect().top-y),bar.height+12);
  };
  const checkBox=async (element,expected)=>{
    const actual=await element.evaluate(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return [x,y,width,height].map(Math.round);
    });
    assert.deepEqual(actual,expected,element.toString());
  };

  for(const kind of ['image','video']){
    await page.goto('about:blank');
    await goto('#/ai-'+kind);
    const faq=page.locator('.guide-faq');
    await measure(kind+'FaqTitle',faq.locator('h2'),'Common questions');
    await measure(kind+'Faq',faq);
    await faq.getByText('How do I fix one detail?',{exact:true}).click();
    assert.equal(await faq.locator('details[open]').count(),1);
    assert.match(await faq.locator('details[open] p').innerText(),/Open Edit image/);
  }

  await goto('#/image-editing');
  await button('Edit it now').waitFor();
  await page.locator('.retouch-hero img,.retouch-guide img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
  assert.equal(await page.locator('.retouch-hero span').textContent(),'Photo retouching');
  await measure('hero',page.locator('.retouch-hero'));
  await measure('heroTitle',page.locator('.retouch-hero h1'),'Brush in a new detail');
  await measure('editButton',button('Edit it now'));
  await checkBox(page.locator('.top'),[0,0,width,52]);
  await checkBox(page.locator('.retouch-hero'),[0,52,width,mobile?676:900]);
  await checkBox(page.locator('.retouch-hero h1'),mobile?[16,432,358,108]:[96,258,672,120]);
  await checkBox(page.locator('.retouch-hero p'),mobile?[16,560,358,48]:[96,398,512,78]);
  await checkBox(button('Edit it now'),mobile?[16,640,358,48]:[96,508,448,52]);
  if(mobile)await checkBox(page.locator('.retouch-hero img'),[0,52,390,380]);
  await capture('retouch');
  const guide=page.locator('.retouch-guide');
  await measure('guide',guide);
  await measure('guideTitle',guide.locator('h2'),'How to retouch part of a photo');
  assert.deepEqual(await guide.locator('article h3').allTextContents(),[
    '1. Choose an image','2. Mark the area','3. Compare and save'
  ]);
  await checkBox(guide,mobile?[0,728,390,1816]:[0,952,1440,862]);
  await checkBox(guide.locator('h2'),mobile?[16,768,358,72]:[295,1032,851,56]);
  const steps=guide.locator('article');
  for(const [i,x] of [96,525,955].entries()){
    const step=steps.nth(i);
    await checkBox(step.locator('img'),mobile?[16,880+i*528,358,380]:[x,1128,389,388]);
    await checkBox(step.locator('h3'),mobile?[16,1280+i*528,358,28]:[x,1540,389,30]);
  }
  const start=button('Choose a photo');
  await checkBox(start,mobile?[16,2456,358,48]:[496,1682,448,52]);
  await belowHeader(guide,'.top');
  await capture('retouch-guide');
  if(mobile)for(const i of [1,2]){
    await belowHeader(steps.nth(i),'.top');
    await capture('retouch-guide-step-'+(i+1));
  }
  await start.click();
  const picker=page.getByRole('dialog',{name:'Choose a picture'});
  await picker.locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/product-shot.jpg'));
  await page.locator('canvas.paint-surface').waitFor();
  await button('Use another image').click();
  await button('Edit it now').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/relight.jpg'));
  await page.locator('canvas.paint-surface').waitFor();
  assert.ok(await button('Download mask').isDisabled());
  await button('Select all').click();
  assert.ok(await button('Download mask').isEnabled());
  await button('Clear').click();
  assert.ok(await button('Download mask').isDisabled());
  await button('Use another image').click();
  await button('Edit it now').waitFor();

  await goto('#/community');
  const explore=link('Explore creators');
  await explore.waitFor();
  const heading=page.getByRole('heading',{name:'Meet the builders',exact:true});
  const people=page.locator('.com-people a');
  await measure('communityTitle',heading,'Meet the builders');
  await measure('communityHeader',page.locator('.com-bar'));
  await page.getByText('The people and open-source projects that make this studio work',{exact:true}).waitFor();
  assert.equal(await people.count(),6);
  await belowHeader(heading,'.com-bar');
  await capture('community');
  await explore.click();
  await route('#/community/creators');
  await page.locator('.com-bar a[href="#/community/creators"][aria-current=page]').waitFor();
  await measure('creatorsTitle',heading,'Meet the builders');
  await measure('directory',page.locator('.com-people'));
  assert.equal(await people.locator('p').count(),6);
  await capture('creators');
  const search=page.getByRole('searchbox',{name:'Search community'});
  await search.fill('Camera coverage');
  assert.equal(await people.count(),1);
  assert.equal(await people.first().getAttribute('href'),'https://github.com/AtomNetw0rk');
  await search.fill('No such builder');
  await page.getByText('No matching creators',{exact:true}).waitFor();
  assert.equal(await people.count(),0);
  await search.fill('');
  assert.equal(await people.count(),6);
  await page.goBack();
  await route('#/community');
  await explore.waitFor();
  assert.deepEqual(heights,mobile ? {
    imageFaqTitle:32,imageFaq:956,videoFaqTitle:32,videoFaq:1092,
    hero:676,heroTitle:108,editButton:48,guide:1816,guideTitle:72,
    communityTitle:26,communityHeader:88,creatorsTitle:26,directory:540
  } : {
    imageFaqTitle:48,imageFaq:835,videoFaqTitle:48,videoFaq:907,
    hero:900,heroTitle:120,editButton:52,guide:862,guideTitle:56,
    communityTitle:26,communityHeader:52,creatorsTitle:26,directory:219
  });
  await write('heights',{width,heights});
});
