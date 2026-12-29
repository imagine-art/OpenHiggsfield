// Follow the existing Explainer planner through Cinema and Editing Room.
// Use four original stills and the studio's saved speech sample. No inference.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {checkBrowser,root} from './check-browser.mjs';
import {delta,downloadButton,exportMovie,frame,number} from './editor-output.mjs';

const pictureNames=['after-hours.jpg','night-crossing.jpg','ember-tide.jpg','amber-dunes.jpg'];
const pictures=pictureNames.map(name=>join(root,'apps/web/public/reel',name));
const speech=join(root,'docs/local-runs/speech.wav');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const topic='The last train before sunrise';
const title='Explainer: '+topic;
const caption='The last train crossed the stone bridge just before sunrise.';

// Compare short audio envelopes. A small offset is allowed for codec delay.
async function compareSpeech(el,base64){
  const context=new OfflineAudioContext(1,1,24000);
  const pcm=async bytes=>(await context.decodeAudioData(bytes)).getChannelData(0);
  const original=await pcm(Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer);
  const output=await pcm(await (await fetch(el.src)).arrayBuffer());
  const energy=(data,i)=>{
    let e=0;
    for(let j=i;j<i+240;j++)e+=data[j]**2;
    return Math.sqrt(e);
  };
  let similarity=0,lag=0;
  for(let d=-40;d<=40;d++){
    let aa=0,bb=0,ab=0;
    for(let i=1200;i<Math.min(original.length,output.length)-1200;i+=240){
      const a=energy(original,i),b=energy(output,i+24*d);
      aa+=a*a;bb+=b*b;ab+=a*b;
    }
    const correlation=ab/Math.sqrt(aa*bb);
    if(correlation>similarity){similarity=correlation;lag=d}
  }
  return {similarity,lagMs:lag,decodedSeconds:output.length/24000};
}

await checkBrowser(async context=>{
  const {page,base,width,goto,button,capture,write}=context;
  page.setDefaultNavigationTimeout(30000);
  const blocked=[];
  await page.route('**/*',reply=>{
    const request=reply.request();
    if(request.url().startsWith(base)&&['GET','HEAD'].includes(request.method())&&!request.url().endsWith('.onnx'))
      return reply.continue();
    blocked.push(request.method());
    return reply.abort();
  });
  const pick=async (label,name)=>{
    await button(label).click();
    const modal=page.getByRole('dialog');
    await modal.getByRole('tab',{name:'My library',exact:true}).click();
    await modal.getByRole('button',{name:'Use '+name,exact:true}).click();
    await modal.waitFor({state:'hidden'});
  };
  await goto('#/library');
  await page.getByLabel('Library files').setInputFiles([...pictures,speech]);
  for(const name of [...pictureNames,'speech.wav'])await button('Select '+name).waitFor();
  await goto('#/explainer-intro');
  await page.getByLabel('Tell me about').fill(topic);
  await button('Build the shot list').click();
  const name=page.getByLabel('Film title');
  await name.waitFor();
  assert.equal(await name.inputValue(),title);
  const shots=page.locator('.shots > button[aria-pressed]');
  assert.equal(await shots.count(),4);
  const beats=['Hook','Cause','How','So what'];
  assert.deepEqual(await shots.locator('strong').allTextContents(),beats);
  for(const [i,file] of pictureNames.entries()){
    await shots.nth(i).click();
    const duration=page.getByRole('slider',{name:/^Length/});
    await duration.press('Home');
    assert.equal(await duration.inputValue(),'1');
    await pick('Use my own file',file);
    await page.waitForFunction(()=>document.querySelector('.board-frame img')?.naturalWidth>0);
  }
  await page.reload();
  await name.waitFor();
  await shots.nth(3).locator('img').waitFor({state:'attached'});
  assert.equal(await shots.locator('img').count(),4);
  for(const label of await shots.locator('small').allTextContents())assert.match(label,/^1 s/);
  await capture('episode-shots');
  await button('Editing room').click();
  const clips=page.locator('.track-picture .clip');
  await clips.nth(3).waitFor();
  assert.equal(await clips.count(),4);
  for(const [i,label] of beats.entries()){
    const clip=clips.nth(i);
    assert((await clip.textContent()).includes(label));
    await clip.click();
    const mode=page.getByRole('tablist',{name:'Framing'}).getByRole('tab',{name:'Fill',exact:true});
    await mode.click();
    assert.equal(await mode.getAttribute('aria-selected'),'true');
  }
  await pick('Add sound','speech.wav');
  await page.locator('.clip-audio').waitFor();
  await page.locator('.caption-tools input[type=file]').setInputFiles({
    name:'narration.srt',mimeType:'application/x-subrip',
    buffer:Buffer.from('1\n00:00:00,250 --> 00:00:03,000\nThe last train\n')
  });
  await page.getByLabel('Caption text').fill(caption);
  await page.getByLabel('Caption style').selectOption('yellow');
  await number(page,'End (s)',3.75);
  const srt=await downloadButton(page,button('Export SRT'));
  assert(srt.toString().includes(caption));
  assert(srt.toString().includes('00:00:00,250 --> 00:00:03,750'));
  await page.reload();
  await clips.nth(3).waitFor();
  assert.equal((await downloadButton(page,button('Export SRT'))).toString(),srt.toString());
  await page.locator('.edit-view').scrollIntoViewIfNeeded();
  await capture('episode-edit');
  const {video,info,bytes}=await exportMovie(context,title,4,true,5,'9:16');
  const start=await video.evaluate(frame,.083);
  const frames=[];
  for(const time of [.625,1.625,2.625,3.625])frames.push(await video.evaluate(frame,time));
  assert(frames[0].yellow>start.yellow+5);
  const edge=await video.evaluate(el=>{
    const ctx=new OffscreenCanvas(64,96).getContext('2d');
    ctx.drawImage(el,0,0,64,96);
    return [6,90].map(y=>Math.max(...ctx.getImageData(0,y,64,1).data.filter((_,i)=>i%4!==3)));
  });
  assert(edge.every(value=>value>8));
  const differences=frames.slice(1).map((f,i)=>delta(f,frames[i]));
  assert(differences.every(d=>d>5));
  const audio=await video.evaluate(compareSpeech,(await readFile(speech)).toString('base64'));
  assert(audio.similarity>.95 && Math.abs(audio.lagMs)<40);
  await video.evaluate(frame,.625);
  await video.scrollIntoViewIfNeeded();
  await capture('episode-output');
  await page.getByRole('link',{name:'Reopen edit',exact:true}).click();
  await clips.nth(3).waitFor();
  assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),title);
  assert.deepEqual(blocked,[]);
  if(width===1440 && process.env.STUDIO_SCREEN_DIR){
    await writeFile(join(process.env.STUDIO_SCREEN_DIR,'episode.mp4'),bytes);
    await writeFile(join(process.env.STUDIO_SCREEN_DIR,'episode.srt'),srt);
  }
  await write('episode',{width,beats,pictures:pictureNames,info,audio,sha256:digest(bytes),caption,
    subtitlePixels:frames[0].yellow-start.yellow,differences,framing:'Fill',edge,reopened:true,generated:false});
  console.log('Decoded portrait export and matching voice track passed',width);
});
