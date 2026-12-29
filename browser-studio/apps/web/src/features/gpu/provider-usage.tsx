import {useState} from 'react';
import {PROVIDERS} from '@openhiggsfield/providers';
import {Button} from '@openhiggsfield/ui';
import {useLive} from '../../kit/live.ts';
import {modelLists} from '../../kit/studio.ts';
import {modelKey,preview,setRate,usage} from '../../kit/usage.ts';
import {RequestLimit} from '../../kit/request-limit.tsx';

export function ProviderUsage() {
  const stats=useLive(usage);
  const lists=useLive(modelLists);
  const models=PROVIDERS.filter(p=>!p.local).flatMap(p=>[
    ...(lists[p.id]?.models??[]).map(m=>({key:modelKey(p.id,m.id),name:p.name+' · '+m.name+' ('+m.id+')'})),
    ...(lists[p.id]?.text??[]).map(m=>({key:modelKey(p.id,m),name:p.name+' · '+m})),
  ]);
  const [message,tell]=useState('');
  const [which,pick]=useState('');
  const [amount,change]=useState('');
  const [count,choose]=useState(1);
  const key=models.find(m=>m.key===which)?.key??'';
  return <details className="panel" style={{minWidth:0,marginTop:18}}>
    <summary style={{cursor:'pointer'}}>Provider usage · {stats.sent} approved{stats.limit!==null?' of '+stats.limit:''}</summary>
    <div className="stack" style={{marginTop:18}}>
      <RequestLimit/>
      <label className="stack small">Model to estimate
        <select className="input" style={{maxWidth:'100%'}} value={key} onChange={e=>{
          const value=e.target.value; pick(value);
          change(String((stats.rates[value]??0)/1_000_000 || ''));
        }}><option value="">Choose a model</option>{models.map((m,i)=><option key={m.key+i} value={m.key}>{m.name}</option>)}</select>
      </label>
      {key && <>
        <label className="stack small">Your price per request in USD
          <input className="input" inputMode="decimal" placeholder="Check your provider" value={amount} onChange={e=>change(e.target.value)}/>
        </label>
        <Button onClick={()=>tell(setRate(key,amount.trim())?'Estimate updated.':'Use a positive price with up to six decimals.')}>Save estimate</Button>
        <label className="stack small">Requests to preview
          <select className="input" value={count} onChange={e=>choose(Number(e.target.value))}>
            {[1,2,3,4].map(value=><option key={value}>{value}</option>)}
          </select>
        </label>
        <p>{preview(key,count)}</p>
      </>}
      <p className="small dim">Your estimate uses the rate you enter. Actual charges depend on model settings and provider terms. Set a spending limit with your provider. Failed jobs still count toward the tab limit. Stop cancels waiting on this device. Check the provider before retrying.</p>
      <p role="status">{message}</p>
      <div className="row wrap"><a className="btn btn-soft btn-small" href="#/sources">Connect a provider</a><a className="btn btn-soft btn-small" href="#/assets">Find results</a></div>
    </div>
  </details>;
}
