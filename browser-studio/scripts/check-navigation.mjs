import assert from 'node:assert/strict';
import {checkBrowser} from './check-browser.mjs';

await checkBrowser(async ({page,width,mobile,route,goto,capture,write,button})=>{
  const rect=locator=>locator.evaluate(element=>{
    const box=element.getBoundingClientRect();
    return [box.x,box.y,box.width,box.height].map(Math.round);
  });
  const measurements={};
  const editor=page.locator('main button[aria-label^="Model:"]').first();
  const home=async()=>{await page.goBack();await route('#/home');await page.locator('.home .model-wall').waitFor()};
  await goto('#/home');
  await page.locator('.home .wall-tile').nth(5).waitFor();
  await capture('home');
  for(const selector of ['.top','.spotlight','.tool-cover','.launch-wrap','.launch-card','.gpu-banner','.wall-promo','.wall-tile']){
    measurements[selector]=await rect(page.locator(selector).first());
  }
  assert.deepEqual(measurements['.top'], [0,0,width,mobile?62:72]);
  assert.deepEqual(measurements['.spotlight'].slice(0,3), [0,0,width]);
  const gallery=page.locator('.tool-cover');
  assert.equal(await gallery.count(),6);
  const [start,top,,height]=measurements['.tool-cover'];
  assert.ok(top+height<page.viewportSize().height, 'first tools visible on load');
  const [last,,cardWidth]=await rect(gallery.nth(mobile?1:5));
  assert.ok(Math.abs(width-start-last-cardWidth)<=1, 'tool gallery is centred');
  for (const selector of ['.launch-card','.gpu-banner','.wall-tile']) {
    assert.equal(measurements[selector][0], start, selector+' aligned with tools');
  }
  const dock=page.getByRole('navigation',{name:'Quick navigation'});
  if(!mobile) {
    assert.equal(await dock.isVisible(),false);
    const nav=page.getByRole('navigation',{name:'Main'});
    const trigger=id=>nav.getByRole('link',{name:new RegExp('^'+id,'i')}).first();
    const menu=page.locator('.mega');
    for(const [name,count] of [['Image',4],['Video',4],['Studios',11],['Community',3],['More',4]]) {
      await trigger(name).hover();
      const list=page.locator('.mega-'+name.toLowerCase());
      await list.waitFor();
      await list.locator('img').evaluateAll(items=>Promise.all(items.map(i=>i.decode())));
      await capture('menu-'+name.toLowerCase());
      measurements[name]=[await rect(list),await rect(list.locator('.mega-card').first())];
      const [panel,card]=measurements[name];
      const expected={
        Image:[786,177,124],Video:[786,177,124],Studios:[786,194,152],
        Community:[586,174,132],More:[786,177,124]
      }[name];
      const [left,,triggerWidth]=await rect(trigger(name));
      const aligned=Math.max(8, Math.min(width-8-panel[2], left+(triggerWidth-panel[2])/2));
      assert.ok(Math.abs(panel[0]-aligned)<=2, name+' alignment');
      assert.equal(panel[1],measurements['.top'][3]+2);
      assert.equal(panel[2],expected[0]);
      assert.deepEqual(card.slice(2),expected.slice(1));
      assert.equal(await list.locator('.mega-card').count(),count);
      assert.equal(await trigger(name).getAttribute('aria-expanded'),'true');
      if(name==='Image'||name==='Video') {
        const models=button('More models');
        await button('More features').click();
        assert.equal(await models.getAttribute('aria-expanded'),'false');
        await models.click();
        assert.equal(await button('Fewer models').getAttribute('aria-expanded'),'true');
        await button('Fewer features').click();
        assert.ok(await list.locator('.creator-links').last().locator('a').count()>5);
      }
      if(name==='More'){
        await button('More workspace').click();
        assert.equal(await list.locator('[href="#/sources"]').count(),1);
      }
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'detached'});
    }
    await trigger('Image').focus();
    await page.keyboard.press('ArrowDown');
    await menu.locator('a:focus').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await trigger('Image').evaluate(el=>el===document.activeElement),true);
    await trigger('Video').focus();
    await page.keyboard.press('ArrowDown');
    await menu.locator('a:focus').waitFor();
    await page.keyboard.press('Enter');
    await route('#/ai/video');
    await editor.waitFor();
    await home();
    await page.keyboard.press('Control+k');
  }else{
    assert.equal(await dock.locator('a').count(),5);
    for(const [id,hash] of [['Community','#/community'],['Profile','#/profile'],['Library','#/gallery/all'],['Generate','#/start/imagine']]){
      await dock.getByRole('link',{name:id}).tap();
      await route(hash);
      if(id==='Generate'){
        await editor.waitFor();
        assert.equal(await dock.count(),0);
      }else{
        await dock.locator('a[aria-current=page][aria-label="'+id+'"]').waitFor();
        assert.equal(await dock.locator('a[aria-current=page]').getAttribute('aria-label'),id);
        // The dock updates before the new page finishes loading.
        const ready={Community:'.show-description h2',Profile:'.profile-intro h1',Library:'.library-empty'};
        await page.locator('main '+ready[id]).waitFor();
        if(id==='Community'){
          await page.locator('.showcase img').evaluateAll(items=>Promise.all(items.map(i=>i.decode())));
          await page.waitForFunction(()=>document.querySelector('.show-feature video')?.readyState>=2);
        }
      }
      await capture('tap-'+id.toLowerCase());
      await home();
    }
    await button('Menu').tap();
    await capture('drawer');
    assert.equal(await dock.isVisible(),false);
    await page.keyboard.press('Escape');
    await button('Menu').waitFor();
    await button('Menu').tap();
    await page.locator('.drawer-tools a[href="#/ai/video"]').tap();
    await route('#/ai/video');
    await editor.waitFor();
    await button('Menu').tap();
    await page.locator('.drawer-tools a[href="#/ai/video"]').tap();
    await page.locator('.drawer').waitFor({state:'detached'});
    await home();
    await button('Menu').tap();
    await button('Search all tools').tap();
  }
  const query=page.getByRole('searchbox',{name:'Tools, models, styles and projects'});
  await query.fill('unknown-zzz-123');
  await page.getByText('Nothing found.').waitFor();
  await query.fill('Canvas');
  const active=page.locator('.hits a[aria-current=true]');
  const best=await active.getAttribute('href');
  assert.equal(best,'#/canvas');
  await query.press('ArrowDown');
  assert.notEqual(await active.getAttribute('href'),best);
  await query.press('ArrowUp');
  assert.equal(await active.getAttribute('href'),best);
  await capture('search');
  await query.fill('Mini Pixel Art');
  const target=await active.getAttribute('href');
  assert.match(target,/^#\/ai\/image\?model=/);
  await query.press('Enter');
  await route(target);
  await button('Model: Mini Pixel Art').waitFor();
  await page.reload();
  await button('Model: Mini Pixel Art').waitFor();
  await home();
  const rail=page.locator('.home .launch');
  await rail.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  if(mobile){
    const touch=await page.context().newCDPSession(page);
    for(const x of [270,214,151,100,61,28]) {
      await touch.send('Input.dispatchTouchEvent',{type:x===270?'touchStart':'touchMove',touchPoints:[{x,y:Math.round(page.viewportSize().height/2)}]});
      await page.waitForTimeout(65);
    }
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.detach();
  }else{
    await rail.hover();
    await button('Next tool').click();
  }
  await page.waitForFunction(()=>document.querySelector('.launch').scrollLeft>220);
  await page.waitForTimeout(500);
  const left=await rail.evaluate(el=>el.scrollLeft);
  const promo=page.locator('.wall-promo');
  await promo.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const savedTop=await page.evaluate(()=>scrollY);
  assert.ok(savedTop>0);
  await promo.click();
  await route('#/sources');
  await button('Use API').waitFor();
  await home();
  await page.waitForFunction(([x,y])=>Math.abs(document.querySelector('.launch').scrollLeft-x)<=1&&Math.abs(scrollY-y)<=1,[left,savedTop]);
  await capture('restored');
  await page.evaluate(()=>scrollTo(0,0));
  await page.locator('.gpu-banner').click();
  await route('#/gpu');
  await button('Use API').waitFor();
  await home();
  const tile=page.locator('.wall-tile').filter({hasText:'Mini Pixel Art'});
  await tile.click();
  await route(target);
  await button('Model: Mini Pixel Art').waitFor();
  await write('geometry',measurements);
  console.log(width,measurements);
});
