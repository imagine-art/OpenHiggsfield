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
  for(const [selector,target] of [
    ['.top',[0,0,width,52]],['.launch-wrap',mobile?[16,76,358,208]:[20,76,1400,320]],
    ['.launch-card',mobile?[16,76,312,208]:[20,76,512,320]],['.gpu-banner',mobile?[16,312,358,198]:[20,424,1400,104]],
    ['.wall-promo',mobile?[16,558,358,212]:[20,576,640,264]],['.wall-tile',mobile?[16,786,171,124]:[676,576,237,124]]
  ]){
    const value=await rect(page.locator(selector).first());
    assert.deepEqual(value,target,selector);
    measurements[selector]=value;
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
        Image:[8,786,177,124],Video:[8,786,177,124],Studios:[71,786,194,152],
        Community:[327,586,174,132],More:[499,786,177,124]
      }[name];
      assert.ok(Math.abs(panel[0]-expected[0])<=4, name+' alignment');
      assert.equal(panel[1],54);
      assert.equal(panel[2],expected[1]);
      assert.deepEqual(card.slice(2),expected.slice(2));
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
  if(mobile){
    const touch=await page.context().newCDPSession(page);
    for(const x of [270,214,151,100,61,28]) {
      await touch.send('Input.dispatchTouchEvent',{type:x===270?'touchStart':'touchMove',touchPoints:[{x,y:140}]});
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
  await page.evaluate(()=>scrollTo({top:385,behavior:'instant'}));
  await page.waitForFunction(()=>scrollY===385);
  await page.locator('.wall-promo').click();
  await route('#/sources');
  await button('Choose a model').waitFor();
  await home();
  await page.waitForFunction(left=>Math.abs(document.querySelector('.launch').scrollLeft-left)<=1&&Math.abs(scrollY-385)<=1,left);
  await capture('restored');
  await page.evaluate(()=>scrollTo(0,0));
  await page.locator('.gpu-banner').click();
  await route('#/gpu');
  await button('Choose a model').waitFor();
  await home();
  const tile=page.locator('.wall-tile').filter({hasText:'Mini Pixel Art'});
  await tile.click();
  await route(target);
  await button('Model: Mini Pixel Art').waitFor();
  await write('geometry',measurements);
  console.log(width,measurements);
});
