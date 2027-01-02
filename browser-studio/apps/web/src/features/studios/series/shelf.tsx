import { sampleClip } from '../../../kit/reel.ts';
import { Button, SearchBox, toast } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { FILMS, type Film } from '../../../kit/films.ts';
import { go } from '../../../kit/router.ts';
import { blankSeries, parseScript, type Series } from './script.ts';
import { chooseProject, listProjects, saveProject, type Entry } from './workspace.tsx';

function fromFilm(film:Film, vertical:boolean):Series {
  const text = 'Title: '+film.title+'\n\n'+film.shots.join('\n\n');
  return {...blankSeries(vertical),...parseScript(text),sampleCast:true};
}

export function SeriesShelf({vertical}:{vertical:boolean}) {
  const kind=vertical?'drama':'anime';
  const [entries,list]=useState<Entry[]>();
  const [search,find]=useState('');
  const [busy,lock]=useState(false);
  const [error,warn]=useState('');
  useEffect(()=>{
    let here=true;
    void listProjects(kind).then(value=>{ if(here)list(value); })
      .catch(()=>{ if(here)warn('Could not read projects. Allow browser storage, then reload.'); });
    return ()=>{ here=false; };
  },[kind]);
  async function launch(id?:string, example?:Film) {
    if(busy)return;
    lock(true);
    try {
      if (id) await chooseProject(kind,id);
      else await saveProject(kind,crypto.randomUUID(),{
        past:[],present:example?fromFilm(example,vertical):blankSeries(vertical),future:[]
      });
      go(vertical?'studios/series/drama':'original-series');
    } catch {
      toast('The project could not be opened. Check browser storage and try again.',{bad:true});
      lock(false);
    }
  }
  const matches=entries?.filter(item=>item.title.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="episode-shelf">
    <div className="row between wrap">
      <div><h2>{vertical?'Your projects':'Anime projects'}</h2>
        <p className="dim">{vertical?'Continue a vertical story on this device.':'Turn your script, pictures and recordings into an animated episode.'}</p></div>
      <div className="row wrap">
        <SearchBox label="Search projects" value={search} onChange={find}/>
        <Button disabled={busy} tone="lime" onClick={()=>void launch()}>New project</Button>
      </div>
    </div>
    {error ? <p role="alert">{error}</p> : !matches ? <p>Opening projects…</p> : !!matches.length ?
      <div className="episode-shelf-grid">{matches.map(item=><button key={item.id} disabled={busy} onClick={()=>void launch(item.id)}>
        <small>{item.example?'Example project':'Open project'}</small><strong className="cut">{item.title || 'Untitled'}</strong>
      </button>)}</div> :
      <p className="dim">{search?'No project matches. Try a shorter name.':'Your saved projects will appear here.'}</p>}
    <div className="row between wrap"><strong>Start with a story</strong><a href="#/community/examples">Browse example films ↗</a></div>
    <div className="episode-shelf-grid">{FILMS.map(film=><button key={film.id} disabled={busy} onClick={()=>void launch(undefined,film)}>
      <img loading="lazy" src={'./reel/'+film.cover+'.avif'} alt=""/>
      <strong>{film.title}</strong><small>{film.description}</small>
    </button>)}</div>
  </section>;
}

export function Originals({create}:{create:(show:Series)=>void}) {
  const [term,find]=useState('');
  const matches=FILMS.filter(film=>(film.title+' '+film.description).toLowerCase().includes(term.trim().toLowerCase()));
  return <details className="series-originals">
    <summary>Browse original stories</summary>
    <div className="row between wrap">
      <SearchBox label="Search stories" value={term} onChange={find}/>
      <a href="#/community/examples">Browse example films ↗</a>
    </div>
    <div className="episode-shelf-grid">
      {matches.map(film=><article key={film.id}>
        <video src={sampleClip(film.cover)} poster={'./reel/'+film.cover+'.avif'} playsInline controls preload="none" aria-label={film.title+' example clip'}/>
        <strong>{film.title}</strong>
        <small>{film.description}</small>
        <Button size="small" onClick={()=>create(fromFilm(film,false))}>Use {film.title}</Button>
      </article>)}
    </div>
    {!matches.length && <p>No examples match. Try “train” or “letter”.</p>}
  </details>;
}
