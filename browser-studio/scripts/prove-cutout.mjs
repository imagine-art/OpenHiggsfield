// Explicit inference only. Use one already verified local file and one CPU
// worker. Every remote request and every model submission is denied.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { launch } from '../../runtime/launch.mjs';
import { downloadButton } from './editor-output.mjs';

const base=process.env.COMFYUI_DIR;
if (process.argv[2]!=='--subject' || !base) throw Error('Choose --subject and set COMFYUI_DIR to an existing installation.');
const root=fileURLToPath(new URL('..',import.meta.url));
const path='u2net/u2netp.onnx';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const weights=sha(await readFile(join(base,'models',path)));
assert.equal(weights,'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8');
const checkMemory=()=>{
  if(process.platform==='darwin')assert.equal(execFileSync('sysctl',['-n','kern.memorystatus_vm_pressure_level'],{encoding:'utf8'}).trim(),'1','Wait for normal memory pressure.');
};
checkMemory();
process.env.STUDIO_NO_OPEN='1';
const {url,stop}=await launch({localPort:0});
let browser;
try {
  browser=await chromium.launch({channel:process.env.SCREEN_BROWSER||'chrome',headless:true,args:['--disable-gpu']});
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(18000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const issues=[];
  let reads=0;
  page.on('pageerror',e=>issues.push(e.message));
  await page.context().route('**/*',route=>{
    const req=route.request(),u=new URL(req.url());
    if (u.hostname==='127.0.0.1' && ['GET','HEAD','OPTIONS'].includes(req.method())) {
      if (!u.pathname.startsWith('/__models/')) return route.continue();
      if (u.pathname==='/__models/'+path && u.origin===new URL(url).origin && !reads) {
        if(req.method()==='GET')reads++;
        return route.continue();
      }
    }
    issues.push('Blocked '+req.method()+' '+u.pathname);
    return route.abort();
  });
  const output=join(root,'docs/local-runs');
  const save=async name=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.screenshot({path:join(output,name+'.jpg'),quality:87,animations:'disabled'});
  };
  await page.goto(url + '#/gpu');
  await button('Advanced').click();
  await button('Use browser tools').click();
  await page.getByRole('link',{name:/Remove a background/}).click();
  await page.locator('.slot-ask').click();
  const input='docs/local-runs/cutout-source.jpg';
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(join(root,input));
  const quick=page.getByRole('tab',{name:'Quick',exact:true});
  await quick.waitFor();
  assert.equal(await quick.getAttribute('aria-selected'),'true');
  await save('cutout-input');
  checkMemory();
  const start=performance.now();
  await button('Cut out the whole subject').click();
  await button('Object 1').waitFor({timeout:60000});
  const seconds=+(Math.round(performance.now()-start)/1000).toFixed(3);
  const bytes=await downloadButton(page,button('Visible layers as one PNG'));
  const name='apps/web/public/example-cutout.png';
  await page.locator('.layers-mat').evaluate(el=>el.scrollIntoView({block:'center'}));
  await save('cutout-result');
  await page.setViewportSize({width:390,height:844});
  await page.locator('.layers-mat').evaluate(el=>el.scrollIntoView({block:'center'}));
  await save('cutout-result-390');
  await page.setViewportSize({width:1440,height:900});
  assert.equal(reads,1);
  await page.evaluate(()=>location.hash='#/assets');
  await page.reload();
  const item=button('Open Layers from product-shot.jpg');
  await item.click();
  const copy=await downloadButton(page,page.getByRole('dialog').getByRole('button',{name:'Download',exact:true}));
  assert(copy.equals(bytes));
  assert.deepEqual(issues,[]);
  const info={model:'U²-NetP',licence:'Apache-2.0',weights,seconds,input,backend:'wasm',file:name,reads,
    bytes:bytes.length,sha256:sha(bytes),reopened:true,networkRequests:0,captured:new Date().toISOString()};
  await writeFile(join(root,name),bytes);
  await writeFile(join(output,'cutout.json'),JSON.stringify(info,null,2)+'\n');
  console.log(info);
} catch(error) {
  const page=browser?.contexts()[0]?.pages()[0];
  if(page)console.error((await page.locator('body').innerText()).slice(-550));
  throw error;
} finally {await browser?.close();stop();}
