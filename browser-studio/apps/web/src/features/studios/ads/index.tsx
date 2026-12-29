import { Button, LinkButton, Spinner, toast } from '@openhiggsfield/ui';
import { Redo2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDocumentHistory } from '../../../kit/use-document-history.ts';
import { render } from './composite.ts';
import { applyProduct, editVersion, fresh, loadAds, removeResult, saveDraft, saveResult, validate, variants, type Draft, type Result } from './document.ts';
import { ProductFields, BrandFields, CopyFields, Formats, PresenterFields } from './fields.tsx';
import { takeSelection, type Selection } from './handoff.ts';
import { Preview } from './preview.tsx';
import { ApprovedDownload, Review } from './review.tsx';
import './ads.css';

type Loaded = Awaited<ReturnType<typeof loadAds>> & {incoming?:Selection};
function fromSelection(d:Draft, selection:Selection):Draft {
  if (d.locked) return d;
  if (selection.section==='link') {
    return {...applyProduct(d,selection.item,selection.photo),selected:[],format:'video'};
  }
  const start=fresh(d.format==='video');
  const product=d.products.find(p=>p.name===selection.product && p.link===selection.savedLink);
  return {...start,kits:d.kits,products:d.products,kit:d.kit,
    product:{...(product ?? start.product),name:selection.product,photo:selection.photo},
    copies:selection.message.trim() ? [{...start.copies[0]!,hooks:selection.message}] : start.copies,
    ratios:selection.ratios.length ? selection.ratios : start.ratios};
}
export default function AdStudio({section}:{section:string}) {
  const [data,load] = useState<Loaded>();
  const [error,fail] = useState(false);
  useEffect(()=>{
    let active=true;
    void loadAds().then(d=>{if(active)load({...d,incoming:takeSelection(section)});},()=>{if(active)fail(true);});
    return ()=>{active=false;};
  },[]);
  if (error) return <div className="page stack" role="alert">Allow browser storage and reopen the studio to edit saved ads.<LinkButton href="#/marketing-studio">Back to campaigns</LinkButton></div>;
  return data ? <Editor section={section} data={data}/> : <div className="page"><Spinner/> Opening your ads…</div>;
}

function Editor({section,data}:{section:string;data:Loaded}) {
  const [original] = useState<Draft>(()=>data.current?.draft ?? fresh(section==='link'));
  const [pending,hold] = useState(original.locked ? data.incoming : undefined);
  const [d,show] = useState<Draft>(()=>data.incoming ? fromSelection(original,data.incoming) : original);
  const [history,list] = useState(data.history);
  const [saving,status] = useState(data.current ? 'Saved in this browser' : 'New draft');
  const [error,report] = useState('');
  const [at,select] = useState(d===original ? data.current?.preview ?? 0 : 0);
  const [progress,setProgress] = useState<number>();
  const [loading,load] = useState(false);
  const results = useRef<HTMLElement>(null);
  const job = useRef<AbortController|undefined>(undefined);
  const revision = useRef(data.current?.revision ?? 0);
  const confirmed = useRef(revision.current);
  const busy=progress!==undefined || loading;
  const batch = useMemo(()=>variants(d),[d]);
  const invalid = validate(d,batch);
  const current = Math.min(at,Math.max(0,batch.length-1));
  function keep(next:Draft,preview=at) {
    const n=revision.current++;
    status('Saving…');
    return saveDraft(next,n,preview).then(()=>{
      confirmed.current = n+1;
      if (revision.current===n+1) status('Saved in this browser');
    },err=>{
      if (revision.current===n+1) {
        revision.current=confirmed.current;
        status('Unsaved changes');
        report(err instanceof Error && err.message.includes('Another tab') ? err.message : 'Save failed. Free some space in this browser and save again.');
      }
    });
  }
  function showVersion(index:number) {
    select(index);
    void keep(d,index);
  }
  function apply(next:Draft) {
    show(next);
    const index=Math.min(at,Math.max(0,variants(next).length-1));
    select(index);
    report('');
    void keep(next,index);
  }
  const edits=useDocumentHistory(original,apply,!busy);
  const transferred=useRef(false);
  useEffect(()=>{
    if (transferred.current || d===original) return;
    transferred.current=true;
    edits.record(d);
    void keep(d);
  },[]);
  function change(next:Draft,group?:string) {
    if (busy || next===d) return;
    edits.record(next,group);
    apply(next);
  }
  useEffect(()=>()=>job.current?.abort(),[]);
  const review = ()=>results.current?.scrollIntoView({block:'start'});
  async function create() {
    if (busy || invalid || job.current) return;
    const task=new AbortController();
    job.current=task;
    setProgress(0);
    report('');
    try {
      for (const [index,v] of batch.entries()) {
        task.signal.throwIfAborted();
        select(index);
        const media=await render(v,task.signal,f=>setProgress((index+f)/batch.length));
        task.signal.throwIfAborted();
        if (!media.size) throw Error('The export was empty. Try a picture or a shorter video.');
        const result:Result={id:crypto.randomUUID(),date:Date.now(),media,draft:editVersion(v,d),approved:false};
        await saveResult(result);
        list(previous=>[result,...previous]);
        setProgress((index+1)/batch.length);
      }
      select(current);
      requestAnimationFrame(review);
    } catch (e) {
      report(task.signal.aborted ? 'Stopped. Finished ads are still in your history.' :
        e instanceof DOMException && e.name==='QuotaExceededError' ? 'Free some space before saving another ad.' :
        e instanceof Error ? e.message : 'Could not save this ad. Try a smaller file.');
    } finally { job.current=undefined;setProgress(undefined); }
  }
  async function example(){
    if (job.current || d.locked) return;
    const task=new AbortController();
    job.current=task;
    load(true);
    try {
      const res=await fetch('./reel/product-shot.jpg',{signal:task.signal});
      if (!res.ok) throw Error();
      const photo={blob:await res.blob(),name:'Example product.jpg'};
      task.signal.throwIfAborted();
      const draft=fresh(d.format==='video');
      const next={...draft,products:d.products,kits:d.kits,
        product:{...draft.product,name:'River Collection',description:'An evening in the studio',price:'$32',photo},
        kit:{...draft.kit,name:'North Room'}, copies:[{...draft.copies[0]!,hooks:'A quieter kind of evening'}]};
      edits.record(next);
      apply(next);
    } catch {if(!task.signal.aborted)report('The example could not open. Add a photo from your device.');}
    finally {job.current=undefined;load(false);}
  }
  async function store(result:Result){
    await saveResult(result);
    list(all=>all.map(r=>r.id===result.id ? result:r));
  }
  async function remove(id:string){
    await removeResult(id);
    list(all=>all.filter(r=>r.id!==id));
  }
  function edit(next:Draft) {
    change({...next,kits:d.kits,products:d.products});
    window.scrollTo(0,0);
    toast('Editing a copy. The saved version stays in history.');
  }
  return <div className="page ad-studio stack">
    <div className="row between wrap ad-top">
      <a className="dim small" href="#/marketing-studio">← Marketing Studio</a>
      <div className="row wrap">
        <span className="small dim" role="status">{saving}</span>
        <Button size="small" disabled={busy || !edits.canUndo} onClick={edits.undo}><Undo2 size={14}/>Undo</Button>
        <Button size="small" disabled={busy || !edits.canRedo} onClick={edits.redo}><Redo2 size={14}/>Redo</Button>
        <Button size="small" disabled={busy || saving==='Saving…'} onClick={()=>{report('');void keep(d);}}>Save</Button>
        {history.length>0 && <Button size="small" tone="line" onClick={review}>History · {history.length}</Button>}
      </div>
    </div>
    <div className="row between wrap ad-lead">
      <div><h1>{section==='brand'?'Brand studio':section==='link'?'Product link to ad':'Make an ad'}</h1>
        <p className="dim">Turn a product photo into a ready-to-share picture or a short video.</p></div>
      <Button tone="line" busy={loading} disabled={busy||d.locked} onClick={()=>void example()}>Try an example</Button>
    </div>
    {pending && <div className="row wrap panel ad-pending">
      <span>{d.locked?'Unlock the current product to use':'Ready to use'} {pending.section==='link'?pending.item.name:pending.product}.</span>
      <Button size="small" disabled={d.locked||busy} onClick={()=>{change(fromSelection(d,pending));hold(undefined);}}>Apply product</Button>
      <Button size="small" onClick={()=>hold(undefined)}>Keep current ad</Button>
    </div>}
    <div className="ad-layout">
      <fieldset className="panel stack ad-form" inert={busy} disabled={busy}>
        {section==='brand' && <BrandFields draft={d} change={change} expanded/>}
        <ProductFields draft={d} change={change} link={section==='link'}/>
        {section!=='brand' && <BrandFields draft={d} change={change} expanded={false}/>}
        <CopyFields draft={d} change={change}/>
        <PresenterFields draft={d} change={change}/>
      </fieldset>
      <div className="stack panel ad-side">
        <div className="row between wrap">
          <h2>{d.format==='video'?'Opening and end card':'Preview'}</h2>
          {batch.length>1 && batch.length<=24 && <div className="row">
            <Button size="small" disabled={busy || !current} onClick={()=>showVersion(current-1)} aria-label="Previous ad">←</Button>
            <span className="small">{current+1} / {batch.length}</span>
            <Button size="small" disabled={busy || current+1===batch.length} onClick={()=>showVersion(current+1)} aria-label="Next ad">→</Button>
          </div>}
        </div>
        <Preview version={batch[current]}/>
        <fieldset disabled={busy} inert={busy}><Formats draft={d} change={change}/></fieldset>
        <p className="dim small">Rendered on this device · No provider fee</p>
        {invalid && <p className="small">{invalid}</p>}
        {error && <p role="alert">{error}</p>}
        {progress===undefined ? <Button wide size="big" tone="lime" disabled={busy || !!invalid} onClick={()=>void create()}>
          {batch.length>0 && batch.length<=24 ? 'Create '+batch.length+(batch.length===1?' ad':' ads') : 'Create ads'}
        </Button> : <div className="row">
          <progress aria-label="Making ads" value={progress} max={1}/>
          <Button onClick={()=>job.current?.abort()}>Cancel</Button>
        </div>}
      </div>
    </div>
    <section ref={results} className="stack ad-history">
      <div className="row wrap between"><h2>Ad history</h2><ApprovedDownload history={history}/></div>
      <p className="dim">{history.length?'Check the picture, wording and price. Approve a version to download or publish it.':'Pictures and videos you create will appear here for review.'}</p>
      {d.locked && history.length>0 && <p className="small">Unlock your product to edit an earlier version.</p>}
      <div className="ad-grid">{history.map(r=><Review result={r} key={r.id} store={store} edit={edit} locked={busy||d.locked} remove={remove}/>)}</div>
    </section>
  </div>;
}
