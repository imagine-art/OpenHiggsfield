// Browser replay for the final verification pass. No sign-in or external provider is used.
import assert from 'node:assert/strict';
import {checkBrowser} from './check-browser.mjs';

await checkBrowser(async ({page,goto,route,capture,button,write,width})=>{
  await goto('#/profile');
  const profile = page.locator('.profile-page');
  await profile.getByRole('link',{name:/Privacy and access/}).click();
  await route('#/trust');
  const root = page.locator('.team-page');
  const heading = root.getByRole('heading',{name:'Privacy and access'});
  await heading.waitFor();
  const geometry = await heading.boundingBox();
  assert.ok(geometry && geometry.x >= 0 && geometry.x + geometry.width <= width);
  const choices = root.locator('button[aria-pressed]');
  assert.equal(await choices.count(),4);
  for (const choice of await choices.all()) {
    await choice.click();
    assert.equal(await choice.getAttribute('aria-pressed'),'true');
  }
  await root.getByLabel('Private note').fill('Private report for review');
  const pending = page.waitForEvent('download');
  await button('Download private note').click();
  const file = await pending;
  const stream = await file.createReadStream();
  let contents='';
  for await (const bytes of stream) contents+=bytes;
  assert.match(contents,/Private report for review/);
  await button('Clear note').click();
  assert.equal(await root.getByLabel('Private note').inputValue(),'');
  await button('Payment or account').click();
  await capture('team-trust');
  await root.getByRole('link',{name:'Review invoices'}).click();
  await route('#/team/account');
  await root.getByRole('link',{name:'Open team rooms'}).waitFor();
  await capture('team-account');
  await root.getByRole('link',{name:'Team workspace'}).click();
  await route('#/team');
  await root.locator('summary').click();
  await capture('team-setup');
  await root.getByRole('link',{name:'Open team rooms'}).click();
  await route('#/team-plan');
  await page.getByText('Open Live Canvas',{exact:true}).first().waitFor();
  await write('team-check',{width,heading:geometry,draft:!!contents,rooms:true});
});
