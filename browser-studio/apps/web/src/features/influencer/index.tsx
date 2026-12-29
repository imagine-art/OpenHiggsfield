import { missing } from '@openhiggsfield/providers';
import { asset, creations } from '@openhiggsfield/studio-core';
import { Button, Dialog, Field, LinkButton, Segments } from '@openhiggsfield/ui';
import { Lock, LockOpen, Shuffle, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../../features.ts';
import { CountStepper, GenerateButton, InputStatus, SettingChips } from '../../kit/composer.tsx';
import { useDraft } from '../../kit/draft.ts';
import { useAsset, useKept } from '../../kit/live.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import type { Media as Picked } from '../../kit/media.ts';
import { ModelChip } from '../../kit/model-pick.tsx';
import { exportReferences } from '../../kit/reference-export.ts';
import { HistoryActions, report, requiredPicture, SheetButton } from '../../kit/looks/sheet.tsx';
import { useDocumentHistory } from '../../kit/use-document-history.ts';
import { DraftActions, useSaved, type SavedDesign } from './draft.tsx';
import { libraryReference } from '../../kit/reference-media.ts';
import { Media, Results, useMade } from '../../kit/results.tsx';
import { to } from '../../kit/router.ts';
import { askForSource, fit, isOn } from '../../kit/studio.ts';
import { destination, Portrait, saveCharacter } from './portrait.tsx';
import { acceptsPortrait, applyType, categoriesFor, looks, personaPrompt, preset, shuffleInfluencer, toggleLock, type Persona } from './persona.ts';
import './influencer.css';

export default function Influencer({ query }: PageProps) {
  const reference = query.get('ref');
  const look = query.get('look');
  return query.get('mode') === 'photo' ? <Portrait key={reference} reference={reference}/> : <Designer key={look} look={look}/>;
}

type Options = Omit<SavedDesign, 'traits'|'extra'|'photo'>;
type Session = { state: Persona; options?: Options };

function Designer({ look }: { look: string | null }) {
  const store = useSaved<SavedDesign>('design');
  const [revision, reopen] = useState(0);
  const [previous] = useKept<Persona>('persona.v1', preset());
  const [session, remember] = useKept<Session>('persona.session', { state:previous });
  const initial = look && !revision ? { state:preset(look) } : session;

  async function restore() {
    if (!store.saved) return;
    const { traits, extra, photo, ...options } = store.saved;
    const kind = traits.subject === 'animal' ? 'animal' : 'person';
    let id = photo?.assetId;
    if (photo && (!id || !await asset(id))) {
      id = (await libraryReference({ ...photo, kind:'image', assetId:undefined }, 'portrait')).assetId;
    }
    const state = applyType({ kind, picks:traits.values, locked:traits.locked, extra }, kind, id);
    remember({ state, options });
    window.history.replaceState(null, '', '#/influencer/studio');
    reopen(value => value + 1);
  }

  return <Builder key={revision} initial={initial} store={store} remember={remember} restore={restore}/>;
}

function Builder({ initial, store, remember, restore }: {
  initial: Session;
  store: ReturnType<typeof useSaved<SavedDesign>>;
  remember: (session: Session) => void;
  restore: () => Promise<void>;
}) {
  const [state, update] = useState(() => applyType(initial.state, initial.state.kind, initial.state.portrait));
  const [permission, consent] = useState(false);
  const [naming, setNaming] = useState('');
  const [name, setName] = useState('');
  const [busy, wait] = useState(false);
  const made = useMade(c => c.kind === 'image' && (c.from === 'influencer' || c.from === 'portrait'));
  const finished = made.filter(c => c.status === 'done' && c.assetId);
  const [selected, choose] = useState(initial.options?.selected);
  const [tab, show] = useState<Options['tab']>(initial.options?.tab ?? (made.length ? 'history' : 'examples'));
  const chosen = finished.find(c => c.id === selected) ?? finished[0];
  const namingItem = finished.find(c => c.id === naming);
  const portrait = useAsset(state.portrait);
  const filter = useCallback((m: Parameters<typeof acceptsPortrait>[0]) => acceptsPortrait(m, Boolean(state.portrait)), [state.portrait]);
  const draft = useDraft({ kind:'image', from:'influencer', filter, model:initial.options?.model, initial:initial.options?.settings });
  const ready = draft.model && isOn(draft.model.provider);
  const prompt = personaPrompt(state);
  const history = useDocumentHistory(state, update, !busy);
  const options: Options = {
    settings:draft.settings, model:draft.model && draft.model.provider + '/' + draft.model.id,
    selected:chosen?.id ?? selected, tab,
  };
  const settings: Omit<SavedDesign, 'photo'> = { ...options, extra:state.extra, traits:{
    subject:state.kind === 'person' ? 'human' : 'animal', values:state.picks, locked:state.locked,
  } };
  const imageIds = [...(state.portrait ? [state.portrait] : []), ...(tab === 'history' && chosen?.assetId ? [chosen.assetId] : [])];
  useEffect(() => { consent(false); }, [state.portrait]);
  // Only the library ID belongs in autosave. Manual drafts include an independent copy.
  useEffect(() => { remember({state, options}); }, [state, JSON.stringify(options)]);

  function set(next: Persona, field?: string) {
    history.record(next, field);
    update(next);
  }

  async function saveDraft() {
    wait(true);
    try {
      const id = state.portrait;
      const photo = id ? { assetId:id, blob:await requiredPicture(id), name:'Portrait' } : undefined;
      if (await store.save({ ...settings, photo })) window.history.replaceState(null, '', '#/influencer/studio');
    } catch (error) { report(error); }
    finally { wait(false); }
  }

  async function add(file: Picked) {
    wait(true);
    try {
      const saved = await libraryReference(file, 'portrait');
      set(applyType(state, state.kind, saved.assetId));
    } catch (e) { report(e); }
    finally { URL.revokeObjectURL(file.url); wait(false); }
  }

  async function send() {
    if (!draft.model || !ready) { askForSource('Connect an image model to make your portrait. Your choices will stay here.'); return; }
    if (state.portrait && !permission) return;
    wait(true);
    try {
      const blob = await asset(state.portrait);
      if (state.portrait && !blob) throw Error('That portrait is missing. Choose it again from Library.');
      const input = blob && { blob, assetId: state.portrait, name: 'portrait' };
      const useStart = draft.model.slots.start?.required || !draft.model.slots.references;
      const files = input ? (useStart ? { start:input } : { references:[input] }) : {};
      const request = draft.request(prompt, files);
      if (!request) return;
      const reason = missing(fit(request));
      if (reason) throw Error(reason);
      show('history');
      const sent = await draft.send(prompt, files);
      const output = sent.find(c => c.status === 'done');
      if (output) choose(output.id);
    } catch (e) { report(e); }
    finally { wait(false); }
  }

  async function save() {
    const item = creations.find(naming);
    if (!item?.assetId) return;
    wait(true);
    try {
      await saveCharacter(name, item.assetId, item.from === 'portrait' ? 'Portrait reference' : item.prompt);
      setNaming(''); setName('');
    } catch (e) { report(e); }
    finally { wait(false); }
  }

  const blocked = state.portrait && !permission && ready ? 'Confirm permission for this portrait.' : undefined;
  return <div className="split persona persona-builder">
    <aside className="side"><div className="side-body">
      <h1 className="section-title">Persona Builder</h1>
      <p className="dim small">Design a person or animal for a motion clip, outfit or product shot.</p>
      <LinkButton href="#/influencer/studio?mode=photo">Use a portrait or motion clip</LinkButton>
      <div className="row wrap between">
        <HistoryActions busy={busy} history={history}/>
        <Button size="small" disabled={busy || state.locked.length === Object.keys(state.picks).length} onClick={() => set(shuffleInfluencer(state))}><Shuffle size={13} />Surprise me</Button></div>
      {state.portrait ? <div className="stack">
        <div className="row">{portrait && <img className="persona-ref" src={portrait} alt="Your portrait" />}
          <Button size="small" onClick={() => set(applyType(state, state.kind))}>Remove portrait</Button></div>
        <label className="small"><input type="checkbox" checked={permission} onChange={e => consent(e.target.checked)}/> I have permission to use this portrait.</label>
      </div> : <>
        <Segments label="Subject" options={[['person','Person'],['animal','Animal']]} value={state.kind} onChange={kind => { if (kind !== state.kind) set(applyType(state,kind)); }} />
        {!busy && <MediaButton label="Start from a portrait" accept="image" onPick={([file]) => file && void add(file)}>Start from a portrait</MediaButton>}
        <small className="dim">A portrait sets the subject’s appearance and stays in your Library on this device.</small>
      </>}
      {Object.entries(categoriesFor(state.kind, state.portrait)).map(([key, trait]) => {
        const fixed = state.locked.includes(key);
        return <fieldset key={key} className="trait">
          <legend className="label"><button type="button" aria-pressed={fixed} aria-label={'Lock ' + trait.label}
            title={fixed ? 'Unlock for shuffle' : 'Keep when shuffling'} onClick={() => set(toggleLock(state,key))}>
            {fixed ? <Lock size={12} /> : <LockOpen size={12} />} {trait.label}</button></legend>
          {trait.options.map(o => <button key={o} type="button" aria-pressed={state.picks[key] === o}
            disabled={fixed && state.picks[key] !== o}
            onClick={() => { if (state.picks[key] !== o) set({ ...state, picks: { ...state.picks, [key]:o } }); }}>{o}</button>)}
        </fieldset>;
      })}
      <Field label="Anything else"><textarea className="input" value={state.extra} onChange={e => set({ ...state, extra:e.target.value }, 'notes')} placeholder="Round glasses and a blue scarf" /></Field>
      <ModelChip draft={draft} look="row" />
      <div className="row wrap"><SettingChips draft={draft} />{draft.model?.provider !== 'launcher-image' && <CountStepper draft={draft} />}</div>
      <InputStatus draft={draft}/>
      <div className="row wrap">
        <DraftActions busy={busy || store.busy} exists={!!store.saved} error={store.error} save={saveDraft}
          restore={() => { wait(true); void restore().catch(report).finally(() => wait(false)); }} remove={() => void store.save()}/>
        <SheetButton sheet={{ name:'Persona brief', details:prompt, settings, imageIds }}/>
        <Button size="small" onClick={() => void exportReferences('portrait-design', { ...state, prompt, options }, imageIds).catch(report)}>Download design</Button>
      </div>
    </div>
    <div className="side-foot">{blocked && <p className="small dim">{blocked}</p>}{!ready && <p className="dim small">Choose a local model or connect your own account to make a portrait.</p>}
      <GenerateButton draft={draft} onClick={() => void send()} blocked={busy ? 'Working' : blocked}>{ready ? 'Make portrait' : 'Set up a model'}</GenerateButton>
    </div></aside>
    <div className="main stack">
      <Segments label="Portrait gallery" look="tabs" options={[['examples','Explore'],['history','History']]} value={tab} onChange={show}/>
      {tab === 'examples' ? <>
        <h2 className="display page-title">Try a look</h2>
        <p className="dim">Choose an example to set the unlocked details. Lock any feature to keep it while you shuffle.</p>
        <div className="grid grid-3">{looks.map(item => <button key={item.id} type="button" className="persona-style"
          onClick={() => set(preset(item.id, state))}>
          <img src={'./reel/' + item.cover + '.jpg'} alt=""/><strong>{item.title}</strong>
        </button>)}</div>
      </> : <>
      {chosen && <section className="stack">
        <h2 className="section-title">Choose a portrait</h2>
        <div className="persona-selection">{finished.map((c,i) => <button type="button" key={c.id} aria-label={'Choose portrait ' + (i+1)}
          aria-pressed={c.id === chosen.id} onClick={() => choose(c.id)}><Media creation={c}/></button>)}</div>
        <div className="row wrap">
          <Button onClick={() => setNaming(chosen.id)}><UserPlus size={15} />Save as element</Button>
          <LinkButton href={to('influencer/studio',{ mode:'photo', ref:chosen.id })}>Motion</LinkButton>
          <LinkButton href={destination('outfit',chosen.id,'')}>Try an outfit</LinkButton>
          <LinkButton href={destination('product',chosen.id,'')}>Show a product</LinkButton>
        </div>
        <p className="small dim">Outfits and product shots need a model that combines two photos. <a href="#/sources"><u>Set up a model</u></a></p>
      </section>}
      <Results list={made} empty={<p className="dim">Your generated and imported portraits will appear here.</p>}/>
      </>}
      <section className="panel stack"><h2>Your brief</h2><p className="persona-brief">{prompt}</p></section>
    </div>
    <Dialog open={Boolean(namingItem)} onClose={() => setNaming('')} title="Save as element" width={420}>
      <div className="stack">{namingItem && <Media creation={namingItem}/>}
        <Field label="Name"><input className="input" value={name} onChange={e => setName(e.target.value)} data-focus /></Field>
        <Button tone="lime" busy={busy} disabled={!name.trim()} onClick={() => void save()}>Save</Button></div>
    </Dialog>
  </div>;
}
