// Verify saved, local browser output without a running server or a provider account.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
export const directory=process.env.STUDIO_SCREEN_DIR||join(root,'docs/access');
const hash=value=>createHash('sha256').update(value).digest('hex');
export const groups={
  setup:{
    sources:['kit/usage.ts','kit/notebook.ts','kit/notebook-card.tsx','kit/quick-setup.tsx','kit/api-setup.tsx','kit/gpu-command.tsx','kit/source-card.tsx','kit/source-dialog.tsx','kit/studio.ts','kit/draft.ts','features/gpu/index.tsx','features/gpu/gpu.css','features/agent/agent.css','features/pricing/pricing.css','features/gpu/provider-usage.tsx'],
    screenshots:['gpu','notebook','models','import','sources','launcher','limit','pricing','agent'],
  },
  learning:{
    sources:['features/learn/index.tsx','features/learn/help.tsx','kit/access-routes.ts','features/profile/index.tsx','features/languages/index.tsx','kit/language.ts','kit/language.css','features/learn/learn.css'],
    screenshots:['academy','lessons','help','rights','enterprise','account','organization','agent-start','contact','changes','profile','spanish','arabic','translated'],
  },
  rooms:{
    sources:['kit/room-access.ts','kit/room-hub.worker.ts','kit/room-host.tsx','features/canvas/room.tsx','features/cinema/room.tsx','features/pricing/team.tsx','features/pricing/pricing.css','features/pricing/index.tsx'],
    screenshots:['team','lobby','canvas-host','canvas-version','cinema-host','cinema-version','projects'],
  },
};
export async function sourceId(group) {
  const files=groups[group].sources.map(name=>join(root,'apps/web/src',name));
  if(group==='setup')files.push(join(root,'packages/catalog/src/provider-rates.ts'),join(root,'../runtime/Studio-Colab.ipynb'),...['dubbing','openrouter'].map(s=>join(root,'packages/providers/src/adapters',s+'.ts')));
  return hash(Buffer.concat(await Promise.all(files.map(f=>readFile(f)))));
}
export async function screenId(id,width) {
  const jpeg=await readFile(join(directory,id+'-'+width+'.jpg'));
  assert.ok(jpeg.length>5000&&jpeg[0]===255&&jpeg[1]===216,'Invalid '+id+' image at '+width);
  return hash(jpeg);
}
export async function verify(group) {
  const source=await sourceId(group);
  for(const width of [390,1440]){
    const facts=JSON.parse(await readFile(join(directory,group+'-'+width+'.json'),'utf8'));
    assert.equal(facts.width,width);
    assert.equal(facts.source,source,'Rebuild and replay '+group+' after changing these components.');
    assert.deepEqual(Object.keys(facts.screens),groups[group].screenshots);
    for(const [id,screen] of Object.entries(facts.screens)){
      assert.equal(screen.picture,await screenId(id,width));
      assert.equal(screen.size,width);
      assert.ok(screen.route.startsWith('#/'));
      assert.ok(screen.box[2]>0&&screen.box[0]>=-1&&screen.box[0]+screen.box[2]<=width+1,id+' out of frame');
    }
    if(group==='setup'){
      assert.deepEqual(facts.tasks,['Z-Image Turbo','SDXL Base 1.0','Real-ESRGAN x4+','Wan 2.2 TI2V 5B','FLUX.1 schnell']);
      assert.equal(facts.selection,'Real-ESRGAN x4+');
      assert.equal(facts.notebook,hash(await readFile(join(root,'../runtime/Studio-Colab.ipynb'))));
      assert.equal(facts.returned,hash(await readFile(join(root,'apps/web/public/reel/amber-dunes.avif'))));
      assert.equal(facts.limit,'2');
      assert.match(facts.preview,/\$0\.30 for 2/);
      assert.ok(facts.noProvider&&facts.retry&&facts.reload);
      assert.equal(facts.offlineChecks,0);
      assert.equal(facts.screens.agent.route,'#/supercomputer');
      assert.deepEqual(facts.screens.agent.box.slice(0,4),width===390?[40,145,310,41]:[496,213,688,41]);
    } else if(group==='learning'){
      assert.deepEqual(facts.languages,[['es','ltr'],['ar','rtl'],['en','ltr']]);
      assert.deepEqual(facts.draft,['Review my workflow','']);
      assert.equal(facts.name,'River Studio');
      assert.equal(facts.organizationTarget,'#/team-plan');
      assert.equal(facts.agentTarget,'#/gpu');
      assert.equal(facts.screens.organization.route,'#/enterprise?from=home');
      assert.equal(facts.screens['agent-start'].route,'#/start/agent?from=team');
      assert.deepEqual(facts.screens['agent-start'].box.slice(0,4),
        width===390?[40,145,310,41]:[496,213,688,41]);
      assert.ok(facts.completed&&facts.noMatches&&facts.article&&facts.cleared&&facts.profileKept);
    } else {
      for(const kind of ['canvas','cinema']) {
        const test=facts[kind];
        assert.deepEqual(test.roles,['waiting','viewer','editor','revoked']);
        assert.equal(test.edited,'Review '+kind);
        assert.ok(test.readOnly&&test.end&&test.retained&&test.rollback);
        assert.match(test.version,new RegExp('^#/'+kind+'/'));
      }
    }
  }
  console.log(group+' evidence and saved captures passed at 390 and 1440.');
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  for(const group of process.argv[2]?[process.argv[2]]:Object.keys(groups))await verify(group);
}
