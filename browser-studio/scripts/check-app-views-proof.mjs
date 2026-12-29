// Validate a saved, local playback against the same form source. Live playback is
// grouped in check-app-views.mjs to avoid reopening Chrome for each form.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {APPS,fillPrompt} from '../packages/catalog/src/apps.ts';
import {coverFor} from '../apps/web/src/features/apps/presentation.ts';
import {recipes as allRecipes} from '../apps/web/src/features/apps/recipes.ts';
// The local cutout has a dedicated comparison tool and is exercised by check-cutout.mjs.
const recipes=allRecipes.filter(app=>app.id!=='image-background-remover');

const root=fileURLToPath(new URL('..',import.meta.url));
const dir=process.env.STUDIO_SCREEN_DIR||join(root,'docs/app-views');
const hash=value=>createHash('sha256').update(value).digest('hex');
const files=['key-color.ts','key-studio.tsx','example-button.tsx','opening.ts','opening-check.tsx','presentation.ts','apps.css','brief.tsx','inputs.ts','index.tsx','recipes.ts','more-tools.tsx','directory.tsx'];
export async function sourceId() {
  const forms=await Promise.all(files.map(name=>readFile(join(root,'apps/web/src/features/apps',name))));
  return hash(Buffer.concat([...forms,await readFile(join(root,'packages/catalog/src/apps.ts'))]));
}
export async function screenId(id,width) {
  const jpeg=await readFile(join(dir,id+'-'+width+'.jpg'));
  assert.ok(jpeg.length>5000&&jpeg[0]===255&&jpeg[1]===216,'Missing screenshot '+id+' '+width);
  let offset=2;
  let dimensions;
  while(offset+9<jpeg.length&&jpeg[offset]===255){
    const marker=jpeg[offset+1];
    const size=jpeg.readUInt16BE(offset+2);
    if([192,193,194].includes(marker)){
      dimensions=[jpeg.readUInt16BE(offset+7),jpeg.readUInt16BE(offset+5)];
      break;
    }
    if(size<2||marker===218)break;
    offset+=size+2;
  }
  assert.deepEqual(dimensions,[width,width===390?844:900],id+' screenshot size');
  return hash(jpeg);
}

async function verify(app,source) {
  const media=app.inputs.filter(i=>['image','video','audio'].includes(i.type));
  const entries=app.inputs.filter(i=>['choice','text'].includes(i.type));
  const answers=Object.fromEntries(entries.map(i=>[i.id,i.type==='choice'?i.options.at(-1):'Cobalt sunrise']));
  for(const width of [1440,390]) {
    const item=JSON.parse(await readFile(join(dir,app.id+'-'+width+'.json'),'utf8'));
    assert.equal(item.source,source,'Rebuild and replay '+app.id+' after changing the forms.');
    assert.equal(item.picture,await screenId(app.id,width));
    assert.deepEqual([item.width,item.app,item.route,item.output],[width,app.id,'#/apps/'+app.id,app.output]);
    assert.equal(item.prompt,fillPrompt(app.prompt,answers));
    assert.deepEqual(item.controls,entries.map(i=>({label:i.label,type:i.type,value:answers[i.id]})));
    assert.deepEqual(item.inputs,media.map(i=>({label:i.label,kind:i.type,required:!i.optional,selected:true})));
    if(item.model)assert.ok(item.model.provider&&item.model.id&&item.model.name&&item.settings);
    else assert.equal(item.setup,true);
    assert.equal(item.cover,coverFor(app).split('/').at(-1));
    assert.ok(item.illustrated);
    if(item.loaded)assert.equal(item.loaded,await screenId(app.id+'-loaded',width));
    if(app.id==='video-background-remover'){
      const {fps,times,removed,width,height}=item.sequence;
      assert.equal(fps,8);
      assert.equal(times.length,8);
      assert.equal(removed.length,8);
      assert.ok(width>0&&height>0&&Math.max(width,height)<=640);
      assert.ok(removed[0]>0&&removed[0]<width*height);
    }
    if(app.id==='virality-predictor'){
      const {samples,seconds,largestChange}=item.opening;
      assert.equal(samples[0].change,0);
      assert.ok(samples.length>=3&&samples.length<=13&&seconds>0&&seconds<=3);
      assert.equal(Math.max(...samples.map(s=>s.change)),largestChange.change);
      assert.ok(largestChange.change>0);
    }
    assert.ok(item.initial[0][1]>=0&&item.initial[0][1]+item.initial[0][3]<=width+1);
    assert.ok(item.initial[4][3]>=168&&item.initial[4][4]>=44);
    assert.ok(item.cleared);
    assert.equal(item.metrics[0][0],'h1');
    assert.ok(item.metrics[0][1]>=0&&item.metrics[0][1]+item.metrics[0][3]<=width+1);
    assert.ok(item.metrics[1][3]>width*.75&&item.metrics[1][3]<=width);
    assert.ok(item.metrics[3][3]>0&&item.metrics[3][4]>0);
    assert.equal(item.metrics[4][0],'.generate');
    assert.ok(item.metrics[4][3]>180&&item.metrics[4][4]>=44);
  }
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  const [id,...extra]=process.argv.slice(2);
  assert.equal(extra.length,0);
  const apps=[...APPS,...recipes].filter(app=>id==='--all'||app.id===id);
  assert.ok(apps.length,'Choose --all or a known app id.');
  const source=await sourceId();
  for(const app of apps)await verify(app,source);
  console.log(apps.length,'application forms with current desktop and phone proof');
}
