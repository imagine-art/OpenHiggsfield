import { useState } from 'react';
import { to } from '../../kit/router.ts';
import { recipes } from './recipes.ts';

export function MoreTools() {
  const [search,setSearch]=useState('');
  const query=search.trim().toLowerCase();
  const items=recipes.filter(app=>(app.name+' '+app.about+' '+app.id).toLowerCase().includes(query));
  return <details className="additional-tools">
    <summary>More tools · {recipes.length}</summary>
    <label>Find another tool<input className="input" type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Try a camera angle or product film"/></label>
    {items.length?<div>{items.map(app=><a href={to('apps/'+app.id)} key={app.id}>{app.name}<small>{app.output}</small></a>)}</div>:<button className="btn" onClick={()=>setSearch('')}>No matches. Clear search</button>}
  </details>;
}
