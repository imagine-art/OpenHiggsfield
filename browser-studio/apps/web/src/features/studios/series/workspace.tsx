import { createStore, get, getMany, keys, set } from 'idb-keyval';
import { Button, toast } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { usePictureHistory, type PictureHistory } from '../../../kit/picture-history.ts';
import { newerDraft, sharedDraft, type SharedDraft } from '../../../kit/shared-draft.ts';

let storage: ReturnType<typeof createStore> | undefined;
const store = () => storage ??= createStore('openhiggsfield-series','shows');
export interface Entry { id:string; title:string; example?:boolean }

export const chooseProject = (kind:string,id:string)=>set(kind+'/active',id,store());
export async function listProjects(kind:string) {
  const db = store();
  const names = (await keys(db)).filter(k=>typeof k==='string' && k.startsWith(kind+'/title/'));
  return (await getMany<Entry>(names,db)).filter(item=>!!item);
}

/** The open episode, scene and panel belong to one tab. */
function sameWork<T extends object>(a:T, b:T) {
  const names = new Set([...Object.keys(a),...Object.keys(b)]);
  names.delete('view');
  return [...names].every(name=>a[name as keyof T]===b[name as keyof T]);
}
/** One project that several tabs may have open. */
export const projectDraft = <T extends {title:string;sampleCast?:boolean}>(kind:string, id:string) =>
  sharedDraft<PictureHistory<T>>(store,'openhiggsfield-series',kind+'/history/'+id,{
    same:(a,b)=>a.past===b.past && a.future===b.future && sameWork(a.present,b.present),
    also:({present})=>[
      [kind+'/title/'+id,{id,title:present.title,example:present.sampleCast}],
      [kind+'/active',id],
    ],
  });

/** Only read the titles when opening the project switcher. Video blobs stay on disk. */
export async function openProjects<T extends {title:string}>(kind:string, id?:string) {
  const db = store();
  const list = await listProjects(kind);
  const active = id ?? await get<string>(kind+'/active',db) ?? kind;
  const draft = projectDraft<T>(kind,active);
  const history = await draft.load();
  if (!history && (id || list.length)) throw Error('That project could not be read. Reload to refresh the list.');
  // The first browser version kept a single series under its kind.
  const original = history ? undefined : await get<T>(kind,db);
  return {active,list,history,original,draft};
}
export function saveProject<T extends {title:string;sampleCast?:boolean}>(kind:string, id:string, history:PictureHistory<T>) {
  return projectDraft<T>(kind,id).save(history);
}

export function useWorkspace<T extends {title:string}>(kind:string, initial:()=>T, busy:boolean, blank=initial) {
  const [seed] = useState(initial);
  const [history,edit] = usePictureHistory(seed,{ limit:24 });
  const [active,activate] = useState('');
  const [draft,setDraft] = useState<SharedDraft<PictureHistory<T>>>();
  const current = useRef(draft);
  const share = (next:SharedDraft<PictureHistory<T>>)=>{ current.current=next; setDraft(next); };
  const [entries,list] = useState<Entry[]>([]);
  const [loading,load] = useState(true);
  const [saving,write] = useState(false);
  const [error,warn] = useState('');
  const [revision,retry] = useState(0);
  const version = useRef(0);
  const doc = history.present;
  const locked = busy || loading;
  const {reset,undo,redo} = edit;
  const open = async (id?:string)=>{
    const current = ++version.current;
    load(true);
    warn('');
    try {
      const value = await openProjects<T>(kind,id);
      if (version.current!==current) return;
      reset(value.history?.present ?? value.original ?? seed,value.history);
      list(value.list);
      activate(value.active);
      share(value.draft);
    } catch (err) {
      if (version.current===current) warn(id ? 'Could not open this project. Your current project is still here.' : 'Could not open projects. Allow storage in this browser and try again.');
    } finally {
      if (version.current===current) load(false);
    }
  };
  useEffect(()=>{
    void open();
    return ()=>{ version.current++; };
  },[kind]);
  const latest = useRef(doc);
  latest.current = doc;
  useEffect(()=>draft?.follow(({past,present,future})=>{
    if (current.current!==draft) return;
    const {view} = latest.current as {view?:unknown};
    reset(present,{past,present:{...present,view},future});
  }),[draft,reset]);
  useEffect(()=>{
    if (!active || !draft) return;
    let here = true;
    write(true);
    void draft.save(history).then(saved=>{
      if (!saved) toast(newerDraft,{bad:true});
      if (!here || !saved) return;
      list(previous=>[{id:active,title:doc.title},...previous.filter(p=>p.id!==active)]);
      warn('');
    }).catch(()=>{
      if (here) warn('Could not save. Free up space in this browser and try again before closing.');
    }).finally(()=>{if(here)write(false);});
    return ()=>{here=false;};
  },[active,draft,history,revision]);
  useEffect(()=>{
    if (!active || locked) return;
    function key(event:KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || !event.ctrlKey && !event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest('input,textarea,[contenteditable=true],dialog')) return;
      const key=event.key.toLowerCase();
      if (key!=='z' && key!=='y') return;
      event.preventDefault();
      if (event.shiftKey || key==='y') redo(); else undo();
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[active,locked,undo,redo]);
  const start = (document:T)=>{
    const id = crypto.randomUUID();
    reset(document);
    activate(id);
    share(projectDraft<T>(kind,id));
  };
  const controls = <div className="row wrap series-projects">
    {active && <>
      <select className="input" aria-label="Saved projects" value={active} disabled={locked || saving || !!error}
        onChange={e=>void open(e.target.value)}>
        <option value={active}>{doc.title || 'Untitled'}</option>
        {entries.filter(p=>p.id!==active).map(item=><option key={item.id} value={item.id}>{item.title || 'Untitled'}</option>)}
      </select>
      <Button size="small" disabled={locked||saving||!!error} onClick={()=>start(blank())}>New project</Button>
      <Button size="small" disabled={locked||saving||!!error} onClick={()=>start({...doc,title:(doc.title || 'Untitled')+' copy'})}>Save a copy</Button>
      <Button size="small" disabled={locked||!edit.canUndo} onClick={undo}>Undo</Button>
      <Button size="small" disabled={locked||!edit.canRedo} onClick={redo}>Redo</Button>
      {!error && <small role="status">{loading?'Opening…':saving?'Saving…':'Saved in this browser'}</small>}
    </>}
    {error && <><span role="alert">{error}</span>
      <Button disabled={locked} onClick={()=>active?retry(n=>n+1):void open()}>Try again</Button></>}
  </div>;
  return {doc,edit,controls,active,locked,start,canOpen:!locked&&!saving&&!error};
}
