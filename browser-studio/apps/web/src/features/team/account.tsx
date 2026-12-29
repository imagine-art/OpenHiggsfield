import {useEffect, useState} from 'react';
import {Button, Field, LinkButton, SearchBox} from '@openhiggsfield/ui';
import {bytes, leave, request, secureLink, type TeamActions, type Workspace} from './client.ts';

interface Review {
  invoice:string; amount:number; currency:string; reason:string; created:number; status:string;
}
interface OwnerAccount {
  reviewing:false; requests:Review[]; subscribed:boolean; used:number; limit:number; included:number;
  plans:{id:string; title:string; currency:string; amount:number; test:boolean; interval:string; every:number; available:boolean;
    bytes:number; offer:string; active?:{status:string; ends?:number; renews:number}}[];
  invoices:{id:string; number:string|null; issued:number; status:string; pdf?:string|null; receipt?:string|null;
    paid:number; currency:string; due:number; discount?:number}[];
}
type Account = OwnerAccount | {reviewing:true; requests:Review[]};
function money(value:number,currency:string) {
  const fmt = new Intl.NumberFormat(undefined,{style:'currency',currency});
  // Stripe uses two decimal places for legacy ISK and UGX amounts.
  const places = ['isk','ugx'].includes(currency.toLowerCase()) ? 2 : fmt.resolvedOptions().maximumFractionDigits ?? 2;
  return fmt.format(value/10**places);
}
function date(unix:number) {return new Date(1000 * unix).toLocaleDateString();}
function Limit({used,limit,name='Organization storage'}:{used:number;limit:number;name?:string}) {
  return <div><div className="team-line"><strong>{name}</strong><span>{bytes(used)} of {bytes(limit)} used</span></div>
    <meter aria-label={name} min={0} value={Math.min(used,limit)} max={limit}/>
    {used >= limit && <p className="small dim">{used > limit ? bytes(used-limit)+' over the limit.' : 'Storage full.'} Free space or raise the limit before uploading another copy.</p>}
  </div>;
}
function RefundDetails({review}:{review:Review}) {
  return <div>
    <p>Refund · {review.status.replaceAll('_',' ')} · {money(review.amount,review.currency)}</p>
    <p className="small dim">Requested {new Date(review.created).toLocaleString()} · {review.reason}</p>
  </div>;
}
function Invoices({team,account,run,busy}:Props & {account:OwnerAccount}) {
  const [query,search] = useState('');
  const needle = query.trim().toLowerCase();
  const reviews = new Map(account.requests.map(row=>[row.invoice,row]));
  const recent = new Set(account.invoices.map(item=>item.id));
  const older = account.requests.filter(row=>!recent.has(row.invoice));
  const visible = account.invoices.filter(item=>
    [item.number,item.id,item.status,date(item.issued),reviews.get(item.id)?.status]
      .some(value=>value?.toLowerCase().includes(needle)));
  return <section className="panel stack">
    <h2>Recent invoices</h2>
    <p className="dim">A refund request goes to a separate reviewer. It leaves your subscription active.</p>
    {!account.invoices.length ? <p>No invoices yet.</p> :
      <SearchBox label="Search recent invoices" value={query} onChange={search} placeholder="Invoice number, date or status"/>}
    {!!account.invoices.length && !visible.length && <p role="status">No recent invoices match. Try another number, date or status.</p>}
    {visible.map(item=>{
      const review = reviews.get(item.id);
      const receipt = secureLink(item.receipt ?? undefined);
      const pdf = secureLink(item.pdf ?? undefined);
      return <div key={item.id} className="team-border stack">
        <div className="team-line">
          <div><strong>{item.number || item.id} · {date(item.issued)}</strong>
            <p>{item.status} · Paid {money(item.paid,item.currency)} · Due {money(item.due,item.currency)}</p>
            {!!item.discount && <p>Discount {money(item.discount,item.currency)}</p>}
          </div>
          <div className="row wrap">
            {receipt && <LinkButton size="small" href={receipt}>Open invoice</LinkButton>}
            {pdf && <LinkButton size="small" href={pdf}>Invoice PDF</LinkButton>}
          </div>
        </div>
        {review ? <RefundDetails review={review}/> : item.status === 'paid' && item.paid>0 &&
          <details><summary>Request a refund</summary>
            <p className="small dim">Explain what happened. Leave out card and bank details.</p>
            <form className="team-line" onSubmit={event=>{
              event.preventDefault();
              const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
              if (!reason) return;
              void run(async()=>{await request(team,'refund',{invoice:item.id,reason});},'Refund requested. Check this invoice for updates.');
            }}>
              <Field label="Reason for the request"><input className="input" required pattern=".*\S.*" maxLength={600} name="reason"/></Field>
              <Button type="submit" disabled={busy}>Request {money(item.paid,item.currency)}</Button>
            </form>
          </details>}
      </div>;
    })}
    {!!older.length && <details>
      <summary>Refunds on earlier invoices ({older.length})</summary>
      {older.map(review=><div className="team-border" key={review.invoice}>
        <strong>{review.invoice}</strong><RefundDetails review={review}/>
      </div>)}
    </details>}
  </section>;
}
type Props = TeamActions & {team:Workspace};
export function TeamAccount({team,run,busy}:Props) {
  const [account,setAccount] = useState<Account>();
  const [failure,failed] = useState('');
  useEffect(()=>{
    setAccount(undefined);
    failed('');
    if (!team.canBill) return;
    const controller = new AbortController();
    void request<Account>(team,'billing',undefined,controller.signal)
      .then(result=>{if (!controller.signal.aborted) setAccount(result);})
      .catch(()=>{if (!controller.signal.aborted) failed('Could not load billing. Refresh to check your access or ask the host to check Stripe.');});
    return ()=>controller.abort();
  },[team]);
  const signIn = secureLink(team.account);
  return <>
    <section className="panel stack">
      <h2>Organization account</h2>
      <div className="team-line"><div><strong>{team.who.email}</strong><p className="dim">
        {team.who.owner?'Owner':team.reviewer?'Refund reviewer':'Member'} · {team.organization}</p></div>
        {signIn && <LinkButton href={signIn}>Manage sign-in</LinkButton>}
      </div>
      {signIn && <p className="small dim">Open your organization’s account settings to review personal details, sign-in methods and active sessions.</p>}
      {!team.billingConfigured && <p>Your organization manages storage directly. No subscription is connected to this site.</p>}
      {team.limit !== undefined && team.used !== undefined && <Limit used={team.used} limit={team.limit}/>}
      {team.billingConfigured && !team.canBill && <p className="dim">Only your team owner can manage the subscription or request a refund.</p>}
      {team.spaces.map(s=><div key={s.id}>
        <Limit name={s.name} used={s.used} limit={s.bytes}/>
        {s.archived ? <p className="small dim">Archived</p> : s.role==='viewer' ? <p className="small dim">View only</p> : s.available !== undefined &&
          <p className="small dim">{bytes(s.available)} left under your workspace and group limits.</p>}
      </div>)}
      <p className="small dim">Your organization’s storage limit applies separately. Each file can be up to {bytes(team.maxFileSize)}.</p>
    </section>
    {failure ? <p role="alert">{failure}</p> : team.canBill && !account && <p role="status">Checking billing with Stripe…</p>}
    {account?.reviewing && <section className="panel stack">
      <h2>Review refunds</h2><p>Approval returns the full payment to its original payment method. The subscription stays the same.</p>
      {!account.requests.length && <p className="dim">There are no refund requests.</p>}
      {account.requests.map(r=><div key={r.invoice} className="team-border stack">
        <strong>{money(r.amount,r.currency)} · {r.invoice}</strong><p>{r.reason}</p>
        <p className="small dim">{new Date(r.created).toLocaleString()} · {r.status}</p>
        {['requested','submitting'].includes(r.status) && <div className="row wrap">
          {['approve',...(r.status==='requested'?['decline']:[])].map(choice=>
            <Button disabled={busy} key={choice} onClick={()=>{
              if (confirm((choice==='approve'?'Refund ':'Decline the refund of ')+money(r.amount,r.currency)+' for '+r.invoice+'?')) {
                void run(async()=>{await request(team,'review',{invoice:r.invoice,choice});},'Decision recorded. Check the refund status below.');
              }
            }}>{choice==='decline'?'Decline':r.status==='submitting'?'Retry approval':'Approve refund'}</Button>)}
        </div>}
      </div>)}
    </section>}
    {account && !account.reviewing && <>
      <section className="panel stack">
        <div className="team-line"><h2>Storage plan</h2>
          <Button disabled={busy} onClick={()=>void run(()=>leave(team,'portal'))}>Manage billing in Stripe</Button></div>
        <Limit used={account.used} limit={account.limit}/>
        <p>{bytes(account.included)} included · {account.subscribed ? 'Subscription details below' : 'No subscription'}</p>
        <p className="dim">Change or cancel your subscription, update tax details and find earlier invoices in the billing portal.</p>
        {account.plans.filter(p=>p.active || (!account.subscribed && p.available)).map(p=>
          <div className="team-line team-border" key={p.id}>
            <div><strong>{p.title} · {bytes(p.bytes)}{p.test?' · Test mode':''}</strong>
              <p>{money(p.amount,p.currency)} every {p.every === 1 ? p.interval : p.every+' '+p.interval+'s'} before discounts and tax</p>
              {p.active ? <p>{p.active.status} · {p.active.ends?'Ends '+date(p.active.ends):'Current period ends '+date(p.active.renews)}</p> :
                <p className="dim">{p.offer && <strong>{p.offer} </strong>}Enter an offer code in Stripe to check the discount and final total before paying.</p>}
            </div>
            {!account.subscribed && <Button disabled={busy} onClick={()=>void run(()=>leave(team,'checkout',{price:p.id}))}>Review in Stripe</Button>}
          </div>)}
      </section>
      <Invoices team={team} account={account} busy={busy} run={run}/>
    </>}
  </>;
}
