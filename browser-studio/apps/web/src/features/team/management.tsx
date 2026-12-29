import { useEffect, useRef, useState } from 'react';
import { Button, Field } from '@openhiggsfield/ui';
import { save } from '../../kit/media.ts';
import { bytes, request, type Activity, type Member, type Space, type TeamActions, type Workspace } from './client.ts';

type Props = TeamActions & {team:Workspace};
const unit = 1024 * 1024;

export function GroupForm({team,busy,run,group}:Props & {group?:Member}) {
  const members = team.membership?.filter(row=>row.team===group?.id).map(row=>row.member) || [];
  return <details className="team-border">
    <summary>{group ? group.name+' · '+members.length+' members' : 'Create a group'}</summary>
    <form className="stack" onSubmit={event=>{
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      void run(async()=>{
        await request(team,'group',{id:group?.id,version:group?.version,name:data.get('name'),members:data.getAll('member')});
        if (!group) form.reset();
      },group ? 'Group membership saved.' : 'Group created. Give it a role in a workspace to grant access.');
    }}>
      <Field label="Group name">
        <input className="input" name="name" maxLength={120} required defaultValue={group?.name} placeholder="Film editors"/>
      </Field>
      <fieldset className="team-members">
        <legend>Members</legend>
        {team.directory?.filter(person=>person.kind==='User').map(person=><label key={person.id}>
          <input disabled={busy} type="checkbox" name="member" value={person.id} defaultChecked={members.includes(person.id)}/>
          {person.name}{!person.active && ' · Suspended'}
        </label>)}
      </fieldset>
      <div className="row wrap">
        <Button type="submit" disabled={busy}>{group?'Save group':'Add group'}</Button>
        {group && <Button type="button" disabled={busy} onClick={()=>{
          if (confirm('Remove “'+group.name+'” and all its workspace permissions and limits? Individual grants stay in place.')) {
            void run(async()=>{await request(team,'group',{remove:true,id:group.id,version:group.version});},'Group removed.');
          }
        }}>Remove group</Button>}
      </div>
    </form>
  </details>;
}

export function Limits({team,space,run,busy}:Props & {space:Space}) {
  const choices = team.directory?.filter(person=>person.id!==team.who.id) || [];
  const [selected,select] = useState('');
  const person = choices.find(p=>p.id===selected) || choices[0];
  if (!person) return null;
  const limit = space.limits?.find(rule=>rule.target===person.id);
  const group = person.kind === 'Group';
  const authors = group ? team.membership?.filter(entry=>entry.team===person.id).map(entry=>entry.member) || [] : [person.id];
  const used = space.items.reduce((sum,item)=>authors.includes(item.authorId) ? sum+item.size : sum,0);
  const saveLimit = (amount:number|null,perMember?:boolean) => run(async()=>{
    await request(team,'limit',{space:space.id,target:person.id,bytes:amount,perMember});
  },amount===null?'Storage limit removed.':'Storage limit saved.');
  return <details className="team-border">
    <summary>Storage limits by member or group</summary>
    <div className="stack">
      <p>Set a limit for {space.name}. Zero pauses new uploads. Existing projects stay available. When several limits apply, the smallest amount of free space wins.</p>
      <Field label="Member or group">
        <select className="input" value={person.id} disabled={busy} onChange={event=>select(event.target.value)}>
          {choices.map(target=>{
            const rule = space.limits?.find(entry=>entry.target===target.id);
            return <option value={target.id} key={target.id}>{target.kind==='Group'?'Group · ':''}{target.name}
              {rule ? ' · '+bytes(rule.bytes)+(target.kind==='Group' && rule.perMember?' each':'') : ''}</option>;
          })}
        </select>
      </Field>
      <p className="small dim">{group?'Current members use ':'This member uses '}{bytes(used)} in this workspace.</p>
      <form className="team-line" key={[person.id,limit?.bytes,limit?.perMember].join('-')} onSubmit={event=>{
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void saveLimit(Math.round(Number(data.get('bytes'))*unit),data.get('scope')==='each');
      }}>
        <Field label="Limit in MiB"><input className="input" name="bytes" type="number" min="0" max={Math.floor(Number.MAX_SAFE_INTEGER/unit)}
          required placeholder="250" defaultValue={limit && limit.bytes/unit}/></Field>
        {group && <Field label="Apply to"><select className="input" name="scope" defaultValue={limit?.perMember?'each':'shared'}>
          <option value="shared">Whole group</option><option value="each">Each member</option>
        </select></Field>}
        <Button type="submit" disabled={busy}>Save limit</Button>
        {limit && <Button type="button" disabled={busy} onClick={()=>void saveLimit(null)}>Remove limit</Button>}
      </form>
    </div>
  </details>;
}

export function UsageReport({team}:{team:Workspace}) {
  const [filter,setFilter] = useState('');
  const [author,setAuthor] = useState('');
  const [group,setGroup] = useState('');
  const groups = team.directory?.filter(member=>member.kind==='Group') || [];
  const selected = groups.find(member=>member.id===group);
  const members = new Set(team.membership?.filter(entry=>entry.team===selected?.id).map(entry=>entry.member));
  const spaces = team.spaces.filter(s=>!filter || s.id===filter);
  const creators = new Map(team.spaces.flatMap(s=>s.items.filter(item=>!selected || members.has(item.authorId))
    .map(item=>[item.authorId,item.creator] as const)));
  const chosenAuthor = creators.has(author) ? author : '';
  const rows = spaces.flatMap(space=>{
    const totals = new Map<string,{space:string;workspace:string;archived:boolean;authorId:string;member:string;copies:number;bytes:number}>();
    for (const item of space.items) {
      if (!creators.has(item.authorId) || (chosenAuthor && item.authorId!==chosenAuthor)) continue;
      const row = totals.get(item.authorId) || {space:space.id,workspace:space.name,archived:!!space.archived,
        authorId:item.authorId,member:item.creator,copies:0,bytes:0};
      row.copies++;
      row.bytes+=item.size;
      totals.set(item.authorId,row);
    }
    return [...totals.values()];
  }).sort((a,b)=>b.bytes-a.bytes);
  return <details className="panel">
    <summary>Storage by member</summary>
    <div className="stack">
      <p className="dim">Includes all stored copies, even those in archived workspaces. Group totals use current membership. Your model providers handle generation charges separately.</p>
      <div className="team-line">
        <Field label="Workspace">
          <select className="input" value={filter} onChange={event=>setFilter(event.target.value)}>
            <option value="">All workspaces</option>
            {team.spaces.map(s=><option key={s.id} value={s.id}>{s.name}{!!s.archived && ' · Archived'}</option>)}
          </select>
        </Field>
        {!!groups.length && <Field label="Group">
          <select className="input" value={selected?.id || ''} onChange={event=>{setGroup(event.target.value);setAuthor('');}}>
            <option value="">Everyone</option>
            {groups.map(member=><option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
        </Field>}
        <Field label="Shared by">
          <select className="input" value={chosenAuthor} onChange={event=>setAuthor(event.target.value)}>
            <option value="">All members</option>
            {[...creators].map(([id,email])=><option key={id} value={id}>{email}{!team.directory?.some(member=>member.id===id) && ' · Removed'}</option>)}
          </select>
        </Field>
      </div>
      <div className="team-line">
        <strong>{bytes(rows.reduce((total,row)=>total+row.bytes,0))} in shared projects</strong>
        <Button disabled={!rows.length} onClick={()=>save(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}),'workspace-usage.json')}>Download report</Button>
      </div>
      {!rows.length && <p className="dim">No stored copies match these filters.</p>}
      {rows.map(row=><div className="team-line team-border" key={row.space+row.authorId}>
        <span>{row.workspace}{row.archived && ' · Archived'} · {row.member}</span>
        <strong>{row.copies} {row.copies===1?'copy':'copies'} · {bytes(row.bytes)}</strong>
      </div>)}
    </div>
  </details>;
}

type Filters = {space?:string;search?:string;from?:number;until?:number};
type Results = {records:Activity[]};
function day(value:FormDataEntryValue|null,after=false) {
  if (!value) return;
  const date = new Date(String(value)+'T00:00:00');
  if (after) date.setDate(date.getDate()+1);
  return date.getTime();
}
export function ActivityLog({team,busy,run}:Props) {
  const [results,setResults] = useState<Results & {filters:Filters;more:boolean}>();
  const [dirty,setDirty] = useState(false);
  const [count,setCount] = useState<number>();
  const pending = useRef<AbortController | null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const entries = results?.records ?? team.records ?? [];
  const more = results?.more ?? entries.length===200;
  const before = entries.at(-1)?.seq;
  const filters = results?.filters || {};
  function collect(query:Filters,append=false) {
    void run(async()=>{
      const {records} = await request<Results>(team,'activity',{...query,before:append ? before : undefined});
      setResults({filters:query,records:append?[...entries,...records]:records,more:records.length===200});
      setDirty(false);
    });
  }
  function download() {
    void run(async()=>{
      const control = new AbortController();
      pending.current = control;
      const parts = ['['];
      let size = 0;
      let cursor = (entries[0]?.seq ?? 0) + 1;
      try {
        while (cursor>1) {
          setCount(size);
          const {records} = await request<Results>(team,'activity',{...filters,before:cursor},control.signal);
          if (!records.length) break;
          if (size) parts.push(',');
          parts.push(JSON.stringify(records).slice(1,-1));
          size+=records.length;
          cursor=records.at(-1)!.seq;
          if (records.length<200) break;
        }
        control.signal.throwIfAborted();
        parts.push(']');
        save(new Blob(parts,{type:'application/json'}),'workspace-activity.json');
      } catch (e) {
        if (control.signal.aborted) throw Error('Activity download cancelled.');
        throw e;
      } finally {
        setCount(undefined);
        pending.current=null;
      }
    });
  }
  return <details className="panel">
    <summary>Activity in all workspaces</summary>
    <form className="stack" onChange={()=>setDirty(true)} onReset={()=>{setDirty(false);setResults(undefined);}} onSubmit={event=>{
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      collect({space:String(data.get('space')),search:String(data.get('search')).trim(),from:day(data.get('from')),until:day(data.get('through'),true)});
    }}>
      <div className="team-line">
        <Field label="Search activity"><input className="input" name="search" type="search" disabled={busy} maxLength={254} placeholder="Member, action or project"/></Field>
        <Field label="Activity workspace"><select name="space" className="input" disabled={busy}>
          <option value="">All activity</option>
          {team.spaces.map(space=><option key={space.id} value={space.id}>{space.name}</option>)}
        </select></Field>
      </div>
      <div className="team-line">
        <Field label="From"><input name="from" className="input" type="date" disabled={busy}/></Field>
        <Field label="Through"><input name="through" className="input" type="date" disabled={busy}/></Field>
        <Button type="submit" disabled={busy}>Search activity</Button>
        <Button type="reset" disabled={busy}>Clear filters</Button>
      </div>
    </form>
    <div className="team-line">
      <p className="dim">{dirty?'Search to apply these changes.':'Showing '+entries.length+' entries, newest first'}</p>
      <Button disabled={busy || dirty || !entries.length} onClick={download}>Download all matching activity</Button>
    </div>
    {count!==undefined && <div className="team-line">
      <p role="status">Collected {count} entries…</p>
      <Button onClick={()=>pending.current?.abort()}>Cancel download</Button>
    </div>}
    {entries.map(entry=><div key={entry.seq} className="team-border">
      <strong>{entry.action}{entry.target && ' · '+entry.target}</strong>
      <p className="dim small">{[entry.workspace,entry.who,new Date(entry.created).toLocaleString()].filter(Boolean).join(' · ')}</p>
    </div>)}
    {more && !!before && before>1 && <Button disabled={busy || dirty} onClick={()=>collect(filters,true)}>Show older activity</Button>}
  </details>;
}
