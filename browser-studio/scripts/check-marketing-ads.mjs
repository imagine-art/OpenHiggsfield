// Guide-based private state. Run after the production build at both phone and desktop widths.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBrowser, root } from './check-browser.mjs';

async function inspectPng(page,bytes) {
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const stats = await page.evaluate(async data=>{
    const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'image/png'}));
    const canvas = Object.assign(document.createElement('canvas'),{width:96,height:96});
    const paint = canvas.getContext('2d');
    paint.drawImage(picture,0,0,96,96);
    const pixels = paint.getImageData(0,0,96,96).data;
    const colors = new Set();
    for(let i=0;i<pixels.length;i+=4) if(pixels[i+3]) colors.add(pixels.slice(i,i+3).join());
    return {width:picture.width,height:picture.height,colors:colors.size};
  },bytes.toString('base64'));
  assert.ok(stats.width===1080 && [1350,1920].includes(stats.height),'downloaded image is not full size');
  assert.ok(stats.colors>100,'photo was not painted');
  assert.ok([4/5,9/16].some(ratio=>Math.abs(stats.width/stats.height-ratio)<0.002),'unexpected ad shape');
  return stats;
}

await checkBrowser(async({page,goto,route,button,capture,write})=>{
  await goto('#/marketing-studio');
  const open = page.getByText('Make a finished ad',{exact:true});
  await open.waitFor();
  await capture('marketing-studio');
  await open.click();
  await route('#/studios/marketing/variants');
  await button('Product photo').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/product-shot.jpg'));
  await button('Change Product photo').waitFor();
  const title = page.getByLabel('Product name',{exact:true});
  const price = page.getByLabel('Price on the ad',{exact:true});
  await title.fill('Sunset flask');
  await page.getByLabel('Opening lines',{exact:true}).fill('Keep the warmth for the walk home');
  await price.fill('24.50');
  assert.equal(await button('4:5').getAttribute('aria-pressed'),'true');
  await button('9:16').click();
  await capture('marketing-edit');
  await button('Create 2 ads').click();
  const cards = page.locator('.ad-result');
  await cards.nth(1).waitFor({timeout:30000});
  assert.equal(await cards.count(),2);
  const first = cards.first();
  assert.equal(await first.getByRole('button',{name:'Download',exact:true}).count(),0);
  await first.getByRole('button',{name:'Approve',exact:true}).click();
  const ready = first.getByRole('button',{name:'Download',exact:true});
  const [download] = await Promise.all([page.waitForEvent('download'),ready.click()]);
  const exported = await inspectPng(page,await readFile(await download.path()));
  await capture('marketing-review');
  await page.reload();
  await cards.nth(1).waitFor();
  assert.equal(await title.inputValue(),'Sunset flask');
  const approved = cards.filter({has:button('Withdraw approval')});
  await approved.getByRole('button',{name:'Download',exact:true}).waitFor();
  assert.equal(await approved.count(),1);
  assert.equal(await approved.getByRole('link',{name:'Connect Community to publish'}).getAttribute('href'),'#/community/cloud');
  const lock = page.getByRole('switch',{name:'Lock product'});
  await lock.click();
  assert.ok(await title.isDisabled());
  await page.locator('summary').filter({hasText:'Brand kit'}).click();
  await page.getByLabel('Brand name',{exact:true}).fill('Hillside');
  await button('Save kit').click();
  await button('New kit').click();
  await button('Hillside').click();
  assert.equal(await page.getByLabel('Brand name',{exact:true}).inputValue(),'Hillside');
  await button('Add presenter photos').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,'apps/web/public/reel/headshot.jpg'));
  await button('Change Presenter 1').waitFor();
  await button('Add your own translation').click();
  const localized = page.locator('.ad-copy').nth(1);
  await localized.getByLabel('Language',{exact:true}).fill('Spanish');
  await localized.getByLabel('Opening lines').fill('Prueba {product} de {brand}');
  await localized.getByLabel('Local offer').fill('Oferta {price}');
  await button('Create 4 ads').waitFor();
  assert.equal(await page.locator('.ad-copy').first().getByLabel('Opening lines').inputValue(),'Keep the warmth for the walk home');
  await capture('marketing-variants');
  await lock.click();
  await page.getByText('Saved in this browser',{exact:false}).first().waitFor();
  await goto('#/url-to-video');
  const listing = { '@context':'https://schema.org', '@type':'Product', name:'Auburn cup', url:'https://shop.example.org/cup',
    offers:{price:'16.75',priceCurrency:'USD'}, description:'Hand-glazed by the river.' };
  await page.getByLabel('Read saved page',{exact:true}).setInputFiles({
    name:'cup.html',mimeType:'text/html',
    buffer:Buffer.from('<script type="application/ld+json">'+JSON.stringify(listing)+'</script>'),
  });
  await button('Use details').waitFor();
  await capture('marketing-saved-page');
  await button('Use details').click();
  await title.waitFor();
  assert.equal(await title.inputValue(),listing.name);
  assert.match(await price.inputValue(),/16[.,]75/);
  await title.fill('River cup');
  await price.fill('15.25');
  await page.getByText('Saved in this browser',{exact:false}).first().waitFor();
  await page.reload();
  await title.waitFor();
  assert.equal(await title.inputValue(),'River cup');
  assert.match(await price.inputValue(),/15[.,]25/);
  await write('marketing-flow',{exported,variants:2,corrected:await title.inputValue()});
});
