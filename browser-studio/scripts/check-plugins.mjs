// Run after the coding-only window. The production harness blocks all external requests.
// The route checks cover browser handoff. Native applications must open the resulting files separately.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {readPsd} from 'ag-psd';
import {read} from 'nbtify';
import {unzipSync,strFromU8} from 'fflate';
import {checkBrowser,root} from './check-browser.mjs';

const routes = [
  ['plugins/photoshop','Photoshop','studio.psd'],
  ['plugins/after-effects','After Effects','studio-after-effects.zip'],
  ['plugins/premiere-pro','Premiere Pro','studio-premiere-pro.zip'],
  ['plugins/davinci','DaVinci Resolve','studio-davinci.zip'],
  ['plugins/figma','Figma','studio-figma.zip'],
  ['plugins/blender','Blender','studio.glb'],
  ['plugins/minecraft','Minecraft','studio.schem'],
  ['roblox-studio-intro','Roblox Studio','studio.rbxmx'],
  ['connectors/slack','Slack','studio.png'],
];
await checkBrowser(async ({page,width,goto,button,capture,write})=>{
  const bounds={};
  const preview = page.locator('.ph-stage canvas:not([hidden])');
  const caption = page.getByLabel('Caption',{exact:true});
  await goto('#/plugins/photoshop');
  await preview.waitFor();
  await button('Choose picture').click();
  await page.locator('dialog input[type="file"]').setInputFiles(join(root,'apps/web/public/examples/signal-2.jpg'));
  await page.getByText('Selected · signal-2.jpg',{exact:true}).waitFor();
  await caption.fill('Ocean light');
  await page.getByRole('tab',{name:'Middle'}).click();
  await button('Undo').click();
  assert.equal(await page.getByRole('tab',{name:'Bottom'}).getAttribute('aria-selected'),'true');
  await button('Redo').click();
  await button('Save project').click();
  await page.getByText('Artwork and history saved in this browser.').waitFor();
  await page.reload();
  for (const [path,name,filename] of routes) {
    await goto('#/'+path);
    const slug=path.split('/').at(-1);
    await page.getByRole('heading',{name,exact:true,level:1}).waitFor();
    await preview.waitFor();
    await page.getByText('Selected · signal-2.jpg',{exact:true}).waitFor();
    assert.equal(await caption.inputValue(),'Ocean light');
    assert.equal(await page.getByRole('tab',{name:'Middle'}).getAttribute('aria-selected'),'true');
    const active = page.locator('.ph-nav [aria-current=page]');
    assert.equal(await active.textContent(),name);
    const panel=page.locator('.ph-tools');
    const box=await preview.boundingBox(),tools=await panel.boundingBox();
    assert.ok(box.width>0 && tools.width>0);
    assert.ok(width===390 ? tools.y>=box.y+box.height-1 : tools.x>=box.x+box.width-1);
    bounds[slug]={box,tools};
    await capture('plugins-'+slug);
    const [download]=await Promise.all([page.waitForEvent('download'),panel.locator('.btn-lime').click()]);
    assert.equal(download.suggestedFilename(),filename);
    const bytes=await readFile(await download.path());
    if(filename.endsWith('.psd')) {
      const psd=readPsd(bytes,{useRawData:true,skipThumbnail:true});
      assert.equal(psd.children.length,3);
      assert.equal(psd.children.find(layer=>layer.name==='Caption').text.text,'Ocean light');
    } else if (filename.endsWith('.zip')) {
      const files=unzipSync(bytes);
      for (const entry of ['Picture.png','Backing.png','Caption.png']) assert.ok(files[entry]?.length>512);
      if (slug==='figma') assert.match(strFromU8(files['code.js']),/Ocean light/);
      else if (slug==='after-effects') assert.match(strFromU8(files['Import.jsx']),/endUndoGroup/);
      else assert.equal(strFromU8(files['Studio.xml']).match(/<track>/g).length,3);
    } else if (filename.endsWith('.glb')) {
      assert.equal(bytes.subarray(0,4).toString(),'glTF');
      assert.equal(bytes.readUInt32LE(8),bytes.length);
      const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
      assert.equal(doc.meshes.length,3);
      assert.equal(doc.images.length,3);
      assert.ok(doc.images.every(im=>im.bufferView!==undefined));
    } else if (filename.endsWith('.schem')) {
      const doc=await read(bytes);
      assert.equal(doc.rootName,'Schematic');
      assert.equal(doc.data.BlockData.length,64*36);
    } else if (filename.endsWith('.rbxmx')) {
      assert.match(bytes.toString(),/class="Part"/);
    } else {
      assert.equal(bytes.subarray(1,4).toString(),'PNG');
      await page.getByText('Open the local studio with the helper',{exact:false}).waitFor();
      assert.equal(await button('Send picture').count(),0);
    }
  }
  await write('plugins-layout',{width,bounds});
});
