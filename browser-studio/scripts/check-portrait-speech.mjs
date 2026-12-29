// After the coding freeze only. Supply an authorized portrait and recording,
// build the browser studio and connect a local, preinstalled ComfyUI first.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { fileURLToPath } from 'node:url';

const { LIPSYNC_PORTRAIT: portrait,LIPSYNC_RECORDING: audio,LIPSYNC_CONSENT: consent } = process.env;
if (!portrait || !audio || consent !== 'yes') throw Error('Set LIPSYNC_PORTRAIT and LIPSYNC_RECORDING (at least 3.25 s). Set LIPSYNC_CONSENT=yes only with permission to animate this portrait with that recording.');
const local = 'http://127.0.0.1:8188';
const server = await preview({root:fileURLToPath(new URL('../apps/web',import.meta.url)),preview:{host:'127.0.0.1',port:0,open:false}});
let browser;
try {
  const base = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = await chromium.launch({ channel:process.env.SCREEN_BROWSER || 'chrome' });
  const page = await browser.newPage();
  let submissions = 0;
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === base) return route.continue();
    if (url.origin !== local) return route.abort();
    if (url.pathname === '/prompt' && req.method() === 'POST' && ++submissions !== 1) return route.abort();
    return route.continue();
  });
  await page.addInitScript(url => {
    sessionStorage.setItem('openhiggsfield.sources',JSON.stringify({comfyui:{on:true,key:'',url,remember:false}}));
  }, local);
  await page.goto(base+'/#/video/lip-sync');
  const button = name => page.getByRole('button',{name,exact:true});
  const load = async (name,file) => {
    await button(name).click();
    await page.locator('input[type=file]').last().setInputFiles(file);
    await button('Change ' + name).waitFor();
  };
  await load('Add portrait',portrait);
  await load('Recording',audio);
  await page.getByLabel('Lip sync duration').selectOption('3');
  await page.getByLabel('Start in recording (seconds)').fill('0.25');
  await button('Preview selection').click();
  await page.locator('audio[aria-label="Selected recording"]').waitFor();
  await button('Save draft').click();
  await page.getByText('Draft saved on this device.').waitFor();
  await page.reload();
  await page.getByText('Opened the saved draft.').waitFor();
  const submit = button('Animate portrait locally');
  assert(await submit.isDisabled());
  assert.equal(await page.getByLabel('Start in recording (seconds)').inputValue(),'0.25');
  await page.getByRole('checkbox',{name:/permission to animate/}).check();
  await submit.click();
  await submit.waitFor({timeout:120*60_000});
  assert.match(await page.locator('.portrait-grid [role=status]').innerText(),/Saved to your video library/);
  assert.equal(submissions,1);
  await page.locator('.made-open').first().click();
  const stats = await page.locator('.viewer-media video').evaluate(async video => {
    await video.play(); video.pause();
    const context = new OfflineAudioContext(1,1,48000);
    const decode = async src => context.decodeAudioData(await (await fetch(src)).arrayBuffer());
    const speech = await decode(document.querySelector('.portrait-grid audio').src);
    const result = await decode(video.src);
    const level = (b,start) => {
      const samples = b.getChannelData(0);
      return Array.from({length:600},(_,i)=>{
        const at = (start*200+i)*240;
        return Math.sqrt(samples.subarray(at,at+240).reduce((acc,x)=>acc+x*x,0)/240);
      });
    };
    const x=level(speech,.25),y=level(result,0);
    let best = -1, lag;
    for (let offset=-50;offset<=50;offset++) {
      let dot=0,xx=0,yy=0;
      for(let i=0;i<x.length;i++) {
        const a=x[i], b=y[i+offset]??0;
        dot+=a*b; xx+=a*a; yy+=b*b;
      }
      const score=dot/Math.sqrt(xx*yy);
      if(score>best){best=score;lag=offset*5;}
    }
    return {duration:video.duration, audio:result.duration, similarity:best,lagMs:lag};
  });
  assert(Math.abs(stats.duration-3)<.1 && Math.abs(stats.audio-3)<.1,JSON.stringify(stats));
  assert(stats.similarity>.9 && Math.abs(stats.lagMs)<=40,JSON.stringify(stats));
  console.log(stats);
} finally {
  await browser?.close();
  await server.close();
}
