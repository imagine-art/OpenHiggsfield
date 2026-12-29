import { asset } from '@openhiggsfield/studio-core';
import { Button, Field, Segments, toast } from '@openhiggsfield/ui';
import { useState } from 'react';
import { CountStepper, GenerateButton, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { useKept } from '../../kit/live.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { Pic, type Book } from '../../kit/reference-book.tsx';
import { libraryPicture } from '../../kit/reference-media.ts';
import { Results, useMade } from '../../kit/results.tsx';
import { askForSource, isOn } from '../../kit/studio.ts';
import { acceptsCast, castPlan, type Cast } from './cast.ts';

const examples = ['Reading a map in the morning light at a ferry stop.', 'Walking through a crowded night market, three-quarter view.'];

export function Shots({ cast }: { cast: Book<Cast> }) {
  const [mode, choose] = useState<'scene'|'sheet'>('scene');
  const [permission, allow] = useState(false);
  const [busy, wait] = useState(false);
  const [scene, write] = useKept('cast.scene.' + cast.id, examples[0]!);
  const prefix = 'character/' + cast.id + '/';
  const version = cast.versions?.length ?? 0;
  const draft = useDraft({kind:'image', from:prefix + version + '/' + mode, filter:acceptsCast});
  const made = useMade(c => c.from.startsWith(prefix));
  const plan = draft.model && castPlan(cast, draft.model, scene, mode === 'sheet');
  const ready = draft.model && isOn(draft.model.provider);
  async function send() {
    if (!ready || !plan) { askForSource('Choose a local picture editor or connect your own account to make a shot from references.'); return; }
    if (!permission || busy || !plan.ids.length) return;
    wait(true);
    try {
      const refs = [];
      for (const assetId of plan.ids) {
        const source = await libraryPicture(assetId, cast.name);
        const blob = await asset(source.assetId);
        if (!blob) throw Error('A reference is missing. Restore it and try again.');
        refs.push({ blob, assetId, name: cast.name });
      }
      await draft.send(plan.prompt, plan.useStart ? {start:refs[0]} : {references:refs});
    } catch (error) { toast((error as Error).message, { bad:true }); }
    finally { wait(false); }
  }
  const blocked = busy ? 'Working' : ready && !permission ? 'Confirm permission to use these pictures.' :
    ready && mode === 'scene' && !scene.trim() ? 'Describe the shot first.' : undefined;
  return <div className="stack">
    <p>Use the same references for several shots, then compare them in the element editor.</p>
    {cast.kind === 'character' && <Segments label="Make" options={[['scene','New shot'], ['sheet','Character sheet']]} value={mode} onChange={choose}/>}
    {mode === 'scene' && <>
      <Field label="Describe the scene"><textarea className="input" value={scene} onChange={e => write(e.target.value)} /></Field>
      <div className="row wrap">{examples.map((example,i) => <Button key={example} size="small" onClick={() => write(example)}>{i ? 'Try a night market' : 'Try a ferry stop'}</Button>)}</div>
    </>}
    {plan && <div className="stack">
      <small>References for this shot · {version ? 'version ' + version : 'current pictures'}</small>
      <div className="cast-refs">{plan.ids.map(id => <Pic id={id} key={id} alt="Reference"/>)}</div>
      <details><summary>Review instructions</summary><p className="small dim">{plan.prompt}</p></details>
    </div>}
    <ModelChip draft={draft} look="row"/>
    <div className="row wrap"><SettingChips draft={draft}/><CountStepper draft={draft}/></div>
    {ready ? <label><input type="checkbox" checked={permission} onChange={e => allow(e.target.checked)}/> I have permission to use these references.</label> :
      <p className="dim small">Connect a model that accepts reference pictures. You can use a local model or your own account.</p>}
    <GenerateButton draft={draft} onClick={() => void send()} blocked={blocked}>{ready ? mode === 'scene' ? 'Make shot' : 'Make sheet' : 'Set up a model'}</GenerateButton>
    {made.length > 0 && <>
      <h3>Shots and sheets</h3>
      <p className="dim small">Open this element to pin a sheet or review a finished shot. Originals stay in Library.</p>
      <Results list={made}/>
    </>}
  </div>;
}
