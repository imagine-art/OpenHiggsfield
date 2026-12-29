// Run after the coding freeze. Use an already running local studio launcher with
// Kokoro installed, plus an OpenAI-compatible local chat model on port 11434.
// The check allows no remote traffic or model downloads.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createFile, MP4BoxBuffer } from 'mp4box';

const studio=new URL(process.env.DUB_STUDIO_URL??'http://127.0.0.1:4747/');
assert(studio.protocol==='http:'&&studio.hostname==='127.0.0.1');
const chat='http://127.0.0.1:11434';
const clip=await readFile(new URL('../apps/web/public/reel/after-hours.mp4',import.meta.url));
const rate=48000;
const calibration=Buffer.alloc(44+4*rate*2);
calibration.write('RIFF');calibration.writeUInt32LE(calibration.length-8,4);calibration.write('WAVEfmt ',8);
calibration.writeUInt32LE(16,16);calibration.writeUInt16LE(1,20);calibration.writeUInt16LE(1,22);
calibration.writeUInt32LE(rate,24);calibration.writeUInt32LE(rate*2,28);calibration.writeUInt16LE(2,32);
calibration.writeUInt16LE(16,34);calibration.write('data',36);calibration.writeUInt32LE(calibration.length-44,40);
for(let i=0;i<rate*4;i++)calibration.writeInt16LE(Math.round(1200*Math.sin(2*Math.PI*750*i/rate)),44+i*2);

function packets(bytes) {
  const file=createFile(false);
  file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(Uint8Array.from(bytes).buffer,0),true);
  file.flush();
  const movie=file.getInfo();
  return {audio:movie.audioTracks.length,frames:file.getTrackSamplesInfo(movie.videoTracks[0].id)
    .map(sample=>bytes.subarray(sample.offset,sample.offset+sample.size))};
}

const browser=await chromium.launch({channel:process.env.SCREEN_BROWSER||'chrome'});
try {
  const page=await browser.newPage();
  let translations=0;
  await page.context().route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===studio.origin&&['GET','HEAD','OPTIONS'].includes(req.method()))return route.continue();
    if(url.origin===chat&&url.pathname==='/v1/models'&&req.method()==='GET')return route.continue();
    if(url.origin===chat&&url.pathname==='/v1/chat/completions'&&req.method()==='POST'&&++translations===1)return route.continue();
    return route.abort();
  });
  await page.addInitScript(url=>sessionStorage.setItem('openhiggsfield.sources',JSON.stringify({
    'chat-server':{on:true,key:'',url:url+'/v1',remember:false}
  })),chat);
  const button=name=>page.getByRole('button',{name,exact:true});
  const status=page.locator('.mix-form small[role=status]');
  const upload=async(name,file)=>{
    await button(name).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(file);
    await button(name.startsWith('Change ')?name:'Change '+name).waitFor();
  };
  async function exportClip(name) {
    await button(name).click();
    await status.filter({hasText:'Saved to your video library.'}).waitFor({timeout:300000});
    await page.locator('.made-open').first().click();
    await page.locator('.viewer-media video').waitFor();
    const ready=page.waitForEvent('download');
    await page.getByRole('dialog').getByRole('button',{name:'Download',exact:true}).click();
    return readFile(await (await ready).path());
  }
  await page.goto(new URL('#/audio/translate',studio).href);
  await upload('Original clip',{name:'Our city.mp4',mimeType:'video/mp4',buffer:clip});
  await upload('New recording',{name:'Calibration.wav',mimeType:'audio/wav',buffer:calibration});
  const original=await exportClip('Replace audio locally');
  await page.keyboard.press('Escape');
  await upload('Change Original clip',{name:'With sound.mp4',mimeType:'video/mp4',buffer:original});
  await page.getByRole('tab',{name:'Timed dub',exact:true}).click();
  await button('Try a line').click();
  await page.getByLabel('Words to speak').fill('');
  await page.getByLabel('Start (s) 1').fill('.5');
  await page.getByLabel('Background sound').selectOption('original');
  await button('Translate lines').click();
  await status.filter({hasText:'Review the spoken words'}).waitFor({timeout:90000});
  const text=await page.getByLabel('Words to speak').inputValue();
  assert.equal(translations,1);
  assert.match(text,/dawn|sunrise|daybreak|morning|first light/i);
  await button('Save draft').click();
  await page.getByText('Draft saved on this device.').waitFor();
  await page.reload();
  await page.getByText('Opened the saved draft.').waitFor();
  assert.equal(await page.getByLabel('Words to speak').inputValue(),text);
  const dub=await exportClip('Make timed dub');
  const before=packets(clip),after=packets(dub);
  assert.equal(after.audio,1);
  assert.equal(before.frames.length,after.frames.length);
  for(const [i,packet]of before.frames.entries())assert(packet.equals(after.frames[i]),'Frame '+i+' changed');
  const playback=await page.locator('.viewer-media video').evaluate(async player=>{
    await player.play();player.pause();
    const context=new OfflineAudioContext(1,1,48000);
    const decode=async src=>context.decodeAudioData(await (await fetch(src)).arrayBuffer());
    const sound=await decode(player.src);
    const take=await decode(document.querySelector('audio[aria-label="Voice for line 1"]').src);
    const rms=(data,start,end)=>{
      const samples=data.getChannelData(0).slice(Math.round(start*48000),Math.round(end*48000));
      return Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);
    };
    const speechStart=audio=>{
      for(let i=0;i<300;i++)if(rms(audio,i/100,(i+1)/100)>.03)return i/100;
      throw Error('No speech detected');
    };
    return {duration:player.duration,audio:sound.duration,lead:rms(sound,.1,.4),tail:rms(sound,3.6,3.9),
      speechLag:speechStart(sound)-speechStart(take)};
  });
  assert(Math.abs(playback.duration-4)<.08&&Math.abs(playback.audio-4)<.08);
  assert(playback.lead>.008&&playback.lead<.02&&playback.tail>.008&&playback.tail<.02,JSON.stringify(playback));
  assert(Math.abs(playback.speechLag-.5)<.05,JSON.stringify(playback));
  console.log({text,frames:after.frames.length,...playback});
} finally { await browser.close(); }
