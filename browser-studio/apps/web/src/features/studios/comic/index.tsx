import { Button, Field, Range, Segments, toast } from '@openhiggsfield/ui';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { MediaButton } from '../../../kit/media-pick.tsx';
import { Drawn } from '../../../kit/scene.tsx';
import { newerDraft } from '../../../kit/shared-draft.ts';
import { begin,bookDraft,chapter,move,page,panel,paper,replace,slots,
  type Book,type Chapter,type Layout,type Page,type Panel } from './book.ts';
import { drawPage } from './art.ts';
import { output,type Format } from './export.ts';
import './style.css';

type Tab = 'art' | 'speech' | 'layout';
const cues = ['Neon street','Old car','Moonlit planet','Sunlit dunes','Forest path','Lighthouse','Mountain peaks',
  'Night stage','Temple','Empty room','Silk','Train tunnel','Ocean at dawn'];
export default function ComicStudio() {
  const [book,set] = useState(begin);
  const [shared] = useState(bookDraft);
  const [active,open] = useState(false);
  const [storage,warn] = useState('');
  const [preview,show] = useState('');
  const [error,explain] = useState('');
  const [painted,finish] = useState<{page:Page;direction:string}>();
  const [saved,record] = useState<Book>();
  const [progress,report] = useState<number>();
  const [chapterAt,selectChapter] = useState(0);
  const [pageAt,selectPage] = useState(0);
  const [panelAt,select] = useState(0);
  const [panelTab,tab] = useState<Tab>('art');
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const arrangement = useRef<HTMLSelectElement>(null);
  const background = useRef<HTMLInputElement>(null);
  const intro = location.hash.split('?')[0] === '#/mangaka-intro';
  const operation = useRef<AbortController>(undefined);
  // Another tab can remove the chapter, page or panel that is selected here.
  const c = Math.min(chapterAt,book.chapters.length-1), ch = book.chapters[c]!;
  const p = Math.min(pageAt,ch.pages.length-1), here = ch.pages[p]!;
  const i = Math.min(panelAt,here.panels.length-1), art = here.panels[i]!;
  const boxes = slots(here,book.direction);
  const pending = painted?.page!==here || painted.direction!==book.direction;
  const busy = progress!==undefined;
  useEffect(()=>{
    let live=true;
    const stop = shared.follow(set);
    void shared.load().then(saved=>{ if (live && saved) set(saved); }).catch(()=>{
      if (live) warn('Could not read the saved book. Reload before editing.');
    }).finally(()=>{ if (live) open(true); });
    return ()=>{live=false;stop();operation.current?.abort();};
  },[shared]);
  useEffect(()=>{
    if (!active || storage) return;
    void shared.save(book).then(saved=>saved ? record(book) : toast(newerDraft,{bad:true})).catch(()=>warn('The book could not be saved. Free space in this browser or download your pages.'));
  },[book,active,storage,shared]);
  useEffect(()=>{
    if (!active) return;
    const stop = new AbortController();
    show('');explain('');
    const timer=setTimeout(()=>{
      void drawPage(here,book.direction,stop.signal).then(paint=>{
        if (!stop.signal.aborted) canvas.current?.getContext('2d')?.drawImage(paint,0,0);
      }).catch(reason=>{
        if (!stop.signal.aborted) show((reason as Error).message);
      }).finally(()=>{ if(!stop.signal.aborted) finish({page:here,direction:book.direction}); });
    },90);
    return ()=>{clearTimeout(timer);stop.abort();};
  },[active,here,book.direction]);

  function edit(fields:Partial<Book>) { set({...book,...fields}); }
  function change(fields:Partial<Chapter>) { edit({chapters:replace(book.chapters,c,fields)}); }
  function arrange(fields:Partial<Page>) { change({pages:replace(ch.pages,p,fields)}); }
  function paint(fields:Partial<Panel>) { arrange({panels:replace(here.panels,i,fields)}); }
  function jump(next:number,page=0) { selectChapter(next);selectPage(page);select(0); }
  function focusEditor(target:'title'|'layout'|'art') {
    if (target !== 'title') tab(target);
    requestAnimationFrame(() => {
      const field = target === 'title' ? title.current : target === 'layout' ? arrangement.current : background.current;
      field?.focus({preventScroll:true});
      field?.scrollIntoView({block:'center'});
    });
  }
  async function publish(format:Format) {
    if (operation.current) return;
    const control = operation.current=new AbortController();
    report(0);explain('');
    try {
      await output(book,here.id,format,control.signal,report);
      if (!control.signal.aborted) toast(format==='Page PNG'?'Page saved to Library.':format==='Script TXT'?'Script downloaded.':'Book exported.');
    } catch (reason) { if (!control.signal.aborted) explain((reason as Error).message); }
    finally { report(undefined);operation.current=undefined; }
  }
  if(!active)return <p className="page">Opening your comic…</p>;
  return <div className="page comic" data-intro={intro || undefined}>
    {intro && <section className="comic-intro">
      <h1><strong>Comic</strong> <span>Studio</span></h1>
      <p>{art.image ? 'Your uploaded picture is in place. Select Use 3D background in the panel editor to switch scenes.' :
        'Choose a background for panel '+(i+1)+', add dialogue and arrange the page in either reading order.'}</p>
      <div className="comic-actions">
        <button type="button" disabled={busy} className="btn btn-lime" onClick={()=>focusEditor('title')}>Edit this book</button>
        <button type="button" disabled={busy} className="btn btn-soft" onClick={()=>focusEditor('layout')}>Layout options</button>
      </div>
      <div className="comic-cues" role="group" aria-label="Panel backgrounds">
        {cues.map(cue=><button type="button" key={cue} disabled={busy || !!art.image} aria-label={'Use '+cue}
            aria-pressed={!art.image && art.scene===cue}
            onClick={()=>{paint({scene:cue});focusEditor('art');}}>
          <Drawn name={cue}/><span>{cue}</span>
        </button>)}
      </div>
    </section>}
    <div className="comic-head row wrap between">
      <div><small>COMIC STUDIO</small>{intro ? <h2 className="display">Draw your story</h2> : <h1 className="display">Draw your story</h1>}</div>
      <small className="dim">{storage?'Draft unsaved':book===saved?'Draft saved in this browser':'Saving draft…'}</small>
    </div>
    {storage && <p role="alert">{storage}</p>}
    <fieldset className="comic-grid" disabled={busy}>
      <aside className="panel stack">
        <Field label="Book title"><input ref={title} className="input" value={book.title} onChange={e=>edit({title:e.target.value})}/></Field>
        <Segments label="Reading order" value={book.direction} options={[[ 'ltr','Left to right'],['rtl','Right to left']]} onChange={direction=>edit({direction})}/>
        <Field label="Chapter"><select className="input" value={c} onChange={e=>jump(+e.target.value)}>
          {book.chapters.map((item,n)=><option key={item.id} value={n}>{n+1} · {item.title}</option>)}
        </select></Field>
        <div className="row wrap">
          <Button size="small" onClick={()=>{edit({chapters:[...book.chapters,chapter()]});jump(book.chapters.length);}}>Add chapter</Button>
          <Button size="small" disabled={!c} onClick={()=>{edit({chapters:move(book.chapters,c,-1)});selectChapter(c-1);}}>Earlier</Button>
          <Button size="small" disabled={c===book.chapters.length-1} onClick={()=>{edit({chapters:move(book.chapters,c,1)});selectChapter(c+1);}}>Later</Button>
        </div>
        <Field label="Chapter title"><input className="input" value={ch.title} onChange={e=>change({title:e.target.value})}/></Field>
        <Field label="Chapter plan"><textarea className="input" rows={3} value={ch.outline} onChange={e=>change({outline:e.target.value})}/></Field>
        <div className="row wrap between"><b>Pages</b><Button size="small" onClick={()=>{change({pages:[...ch.pages,page()]});jump(c,ch.pages.length);}}>Add page</Button></div>
        <div className="comic-pages">{ch.pages.map((item,n)=><button key={item.id} type="button" aria-pressed={p===n} aria-label={'Page '+(n+1)} onClick={()=>jump(c,n)}>
          <span className="comic-tile">{slots(item,book.direction).map((box,j)=><i key={j} style={style(box)}/>)}</span>
          <small>{n+1}</small></button>)}</div>
        <div className="row wrap">
          <Button size="small" disabled={!p} onClick={()=>{change({pages:move(ch.pages,p,-1)});selectPage(p-1);}}>Page up</Button>
          <Button size="small" disabled={p===ch.pages.length-1} onClick={()=>{change({pages:move(ch.pages,p,1)});selectPage(p+1);}}>Page down</Button>
          <Button size="small" disabled={ch.pages.length===1} onClick={()=>{
            if(confirm('Remove this page and all its panels?')){change({pages:ch.pages.toSpliced(p,1)});jump(c,Math.max(0,p-1));}
          }}>Remove page</Button>
          <Button size="small" disabled={book.chapters.length===1} onClick={()=>{
            if(confirm('Remove this entire chapter?')){edit({chapters:book.chapters.toSpliced(c,1)});jump(Math.max(0,c-1));}
          }}>Remove chapter</Button>
        </div>
      </aside>
      <section className="comic-stage stack">
        <div className="row between"><strong>Chapter {c+1} · Page {p+1}</strong><small>1200 × 1680 px</small></div>
        <div className="comic-preview" aria-busy={pending}>
          <canvas aria-label="Page preview" ref={canvas} width={paper.width} height={paper.height}/>
          {boxes.map((box,n)=><button type="button" aria-label={'Panel '+(n+1)} aria-pressed={n===i}
            onClick={()=>select(n)} style={style(box)} key={here.panels[n]!.id}><b>{n+1}</b></button>)}
        </div>
        {preview && <p role="alert">{preview}</p>}
        <small className="dim">Select a panel to edit. The page exports without the edit numbers.</small>
      </section>
      <section className="panel stack">
        <div className="row between wrap">
          <strong>Panel {i+1} of {here.panels.length}</strong>
          <Button size="small" disabled={here.panels.length>=6} onClick={()=>{arrange({panels:[...here.panels,panel()]});select(here.panels.length);}}>Add panel</Button>
        </div>
        <div className="row wrap">
          <Button size="small" disabled={!i} onClick={()=>{arrange({panels:move(here.panels,i,-1)});select(i-1);}}>Move earlier</Button>
          <Button size="small" disabled={i===here.panels.length-1} onClick={()=>{arrange({panels:move(here.panels,i,1)});select(i+1);}}>Move later</Button>
          <Button size="small" disabled={here.panels.length===1} onClick={()=>{
            if(confirm('Remove this panel?')) { arrange({panels:here.panels.toSpliced(i,1)});select(Math.max(0,i-1)); }
          }}>Remove</Button>
        </div>
        <Segments label="Panel editor" value={panelTab} onChange={tab} options={[[ 'art','Picture'],['speech','Dialogue'],['layout','Page layout']]}/>
        {panelTab==='art' && <>
          <MediaButton accept="image" label="Choose panel picture" onPick={files=>{
            const image=files[0]!;
            paint({image:{blob:image.blob,name:image.name},zoom:100,pan:50,tilt:50});
            URL.revokeObjectURL(image.url);
          }}>{art.image?'Replace picture':'Upload or choose from Library'}</MediaButton>
          {art.image ? <div className="row wrap">
            <span className="cut">{art.image.name}</span><Button size="small" onClick={()=>paint({image:undefined})}>Use 3D background</Button>
          </div>:<>
            <Field label="Background cue"><input ref={background} className="input" value={art.scene} onChange={e=>paint({scene:e.target.value})}/></Field>
            <small className="dim">Keywords such as ocean, planet or street choose a built-in 3D background.</small>
          </>}
          <Range label="Zoom" value={art.zoom} min={100} max={300} show={art.zoom+'%'} onChange={zoom=>paint({zoom})}/>
          <Range label="Pan" value={art.pan} min={0} max={100} onChange={pan=>paint({pan})}/>
          <Range label="Tilt" value={art.tilt} min={0} max={100} onChange={tilt=>paint({tilt})}/>
        </>}
        {panelTab==='speech' && <>
          <Field label="Caption"><textarea className="input" dir="auto" rows={2} value={art.caption} onChange={e=>paint({caption:e.target.value})}/></Field>
          <Field label="Speaker"><input className="input" dir="auto" value={art.speaker} onChange={e=>paint({speaker:e.target.value})}/></Field>
          <Field label="Dialogue"><textarea className="input" dir="auto" rows={3} value={art.speech} onChange={e=>paint({speech:e.target.value})}/></Field>
          <Range label="Balloon X" value={art.x} min={0} max={100} onChange={x=>paint({x})}/>
          <Range label="Balloon Y" value={art.y} min={0} max={100} onChange={y=>paint({y})}/>
        </>}
        {panelTab==='layout' && <>
          <Field label="Panel arrangement"><select ref={arrangement} className="input" value={here.layout} onChange={e=>arrange({layout:e.target.value as Layout})}>
            <option value="opening">Wide opening</option><option value="grid">Two columns</option><option value="strip">Stacked</option>
          </select></Field>
          <p className="dim">Add up to six panels. Right-to-left reading starts each row on the right. The scrolling export follows the panel numbers.</p>
        </>}
        <hr/>
        <strong>Export</strong>
        <div className="row wrap">
          {(['Page PNG','PDF','CBZ','Webtoon','Script TXT'] as const).map(name=><Button key={name} tone={name==='Page PNG'?'lime':'soft'}
            disabled={pending || !!preview} onClick={()=>void publish(name)}>{name}</Button>)}
        </div>
        <small className="dim">PNG saves one page. Other formats include all chapters. Long webtoons download as numbered strips in a ZIP file.</small>
        {error && <p role="alert">{error}</p>}
      </section>
    </fieldset>
    {busy && <div className="comic-saving row panel"><progress value={progress} max={1}/><Button onClick={()=>operation.current?.abort()}>Stop export</Button></div>}
  </div>;
}
function style({x,y,width,height}:ReturnType<typeof slots>[number]):CSSProperties {
  return {left:x/paper.width*100+'%',top:y/paper.height*100+'%',width:width/paper.width*100+'%',height:height/paper.height*100+'%'};
}
