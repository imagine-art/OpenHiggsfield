import { Button, Dialog, LinkButton, toast } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { useCommunityHost } from '../../../kit/community-host.ts';
import { myCreatorProfile, publishAd } from '../../../kit/community-publish.ts';
import { fileName, save } from '../../../kit/media.ts';
import { go } from '../../../kit/router.ts';
import { productText, publicationFile, variants, words, type Draft, type Result } from './document.ts';

function nameFor(result:Result) {
  const version=variants(result.draft)[0]!;
  return fileName([version.ratio.replace(':','x'),version.copy.language,productText(version).name].join(' '),result.media.type);
}

export function ApprovedDownload({history}:{history:Result[]}) {
  const [busy,setBusy]=useState(false);
  const approved=history.filter(r=>r.approved);
  if (approved.length<2) return null;
  // Bound the memory used by the same browser archive writer as the layer editor.
  const bundles:Result[][]=[];
  let size=0;
  for (const result of approved) {
    if (!bundles.length || size+result.media.size>100*1024*1024) {
      bundles.push([]);
      size=0;
    }
    bundles[bundles.length-1]!.push(result);
    size+=result.media.size;
  }
  async function download(group:Result[],i:number) {
    setBusy(true);
    try {
      const {archive}=await import('../../../kit/archive.ts');
      const zip=await archive(group.map<[string,Blob]>((r,n)=>[(n+1)+'-'+nameFor(r),publicationFile(r)]));
      save(zip,bundles.length===1?'approved-ads.zip':'approved-ads-'+(i+1)+'.zip');
    } catch { toast('The archive could not be saved. Download the approved ads individually.',{bad:true}); }
    finally {setBusy(false);}
  }
  return <div className="row wrap">{bundles.map((group,i)=>
    <Button key={i} size="small" disabled={busy} onClick={()=>void download(group,i)}>
      Download {group.length} approved {group.length===1?'ad':'ads'} · ZIP{bundles.length>1?' '+(i+1)+' of '+bundles.length:''}
    </Button>)}</div>;
}

function Publish({ result, url, onClose, store }: {result:Result; url:string; onClose:()=>void; store:(r:Result)=>Promise<void>}) {
  const {pb, account} = useCommunityHost();
  const [profile,identify] = useState<string>();
  const [problem,report] = useState('');
  const [sending,wait] = useState(false);
  const [posted,show] = useState('');
  const draft = result.draft;
  const version = variants(draft)[0]!;
  const copy = words(version);
  const [title,rename] = useState(productText(version).name);
  const [caption,edit] = useState([copy.hook,copy.details,copy.offer,copy.action,draft.product.link].filter(Boolean).join('\n'));
  useEffect(()=>{
    let here = true;
    if (pb && account) void myCreatorProfile(pb).then(p=>{
      if (!here) return;
      if (p) identify(p.handle);
      else report('Set up your public creator profile first.');
    },()=>{if(here) report('Check your community connection and try again.');});
    return ()=>{here=false;};
  },[pb,account]);
  const send = async () => {
    if (!pb || !account || !profile || sending || posted) return;
    wait(true);
    report('');
    try {
      const link = await publishAd(pb,title,caption,publicationFile(result));
      show(link);
      await store({...result,publication:{url:link,host:pb.baseURL,at:Date.now()}}).catch(()=>{
        report('Your ad was posted. This browser could not remember the link. Save it before closing.');
      });
    } catch { report('The post could not be confirmed. Check your public profile before trying again.'); }
    finally { wait(false); }
  };
  return <Dialog open title="Publish to Community" onClose={()=>{if(!sending)onClose();}}>
    <div className="stack">
      {posted ? <LinkButton href={posted}>Open published ad</LinkButton> : <>
        <p>The finished file, title and caption will be public. This does not buy advertising.</p>
        {result.media.type.startsWith('video/') ? <video src={url} controls playsInline preload="metadata"/> : <img src={url} alt={copy.hook}/>}
        {!pb || !account || !profile && problem ? <LinkButton href="#/community/cloud">Connect a creator profile</LinkButton> :
          !profile ? <span role="status">Opening your creator profile…</span> : <>
          <p>Post as @{profile} on {new URL(pb.baseURL,location.href).host}</p>
          <label className="field">Post title<input className="input" value={title} disabled={sending} maxLength={120} onChange={e=>rename(e.target.value)}/></label>
          <label className="field">Caption<textarea className="input" rows={5} maxLength={1500} disabled={sending} value={caption} onChange={e=>edit(e.target.value)}/></label>
          {title.length>120 && <p role="alert">Shorten the title to 120 characters.</p>}
          {caption.length>1500 && <p role="alert">Shorten the caption to 1,500 characters.</p>}
          <Button tone="lime" disabled={!title.trim() || title.length>120 || caption.length>1500} busy={sending} onClick={()=>void send()}>Publish publicly</Button>
        </>}
      </>}
      {problem && <p role="alert">{problem}</p>}
    </div>
  </Dialog>;
}

interface ReviewProps {
  result: Result; edit: (draft:Draft)=>void; store:(result:Result)=>Promise<void>; remove:(id:string)=>Promise<void>; locked:boolean;
}
export function Review({result:r,edit,store,remove,locked}:ReviewProps) {
  const [url,show] = useState('');
  const [open,ask] = useState(false);
  const [busy,work] = useState(false);
  const {pb,account} = useCommunityHost();
  const mounted = useRef(false);
  useEffect(()=>{
    mounted.current = true;
    const href = URL.createObjectURL(r.media);
    show(href);
    return ()=>{mounted.current=false;URL.revokeObjectURL(href);};
  },[r.media]);
  const change = async (task:()=>Promise<void>)=>{
    work(true);
    try { await task(); }
    catch { toast('Could not save your review. Free some space and try again.',{bad:true}); }
    finally { if(mounted.current) work(false); }
  };
  const v = variants(r.draft)[0]!;
  const product = productText(v);
  const copy = words(v);
  async function movie() {
    work(true);
    try {
      const [{STUDIOS},{attach,scene,starter,storeDraft}]=await Promise.all([
        import('@openhiggsfield/catalog'), import('../guided/draft.ts'),
      ]);
      const file=await attach(publicationFile(r),nameFor(r));
      if (!mounted.current) return;
      const next=starter(STUDIOS.find(s=>s.id==='ads')!);
      const promise=[copy.hook,copy.details,copy.offer].filter(Boolean).join(' · ');
      await storeDraft({...next,name:product.name,aspect:v.ratio,group:v.kit.name,source:v.product.link,
        brief:{topic:product.name,promise,closing:copy.action},
        scenes:[{...scene('',file.seconds||v.seconds,promise),file}]});
      if (mounted.current) go('studios/ads/movie',{draft:next.id});
    } catch (error) {
      toast(error instanceof Error && !(error instanceof DOMException) ? error.message :
        'Could not save the movie. Free some space in this browser and try again.',{bad:true});
    } finally { if (mounted.current) work(false); }
  }
  return <article className="ad-result panel stack">
    {url && (r.media.type.startsWith('video/') ? <video src={url} controls playsInline preload="metadata"/> : <img loading="lazy" src={url} alt={copy.hook}/>)}
    <strong>{product.name} · {v.ratio} · {v.copy.language}</strong>
    <div>{copy.hook}</div>
    <div className="small dim">{[copy.offer,v.presenter?.name,new Date(r.date).toLocaleString()].filter(Boolean).join(' · ')}</div>
    <div className="row wrap">
      <Button size="small" tone={r.approved?'soft':'lime'} disabled={busy} onClick={()=>void change(()=>store({...r,approved:!r.approved}))}>{r.approved?'Withdraw approval':'Approve'}</Button>
      {r.approved && <>
        <Button size="small" tone="lime" disabled={busy} onClick={()=>save(publicationFile(r),nameFor(r))}>Download</Button>
        <Button size="small" disabled={busy} onClick={()=>void movie()}>Open in movie editor</Button>
      </>}
      <Button size="small" disabled={locked || busy} onClick={()=>edit(r.draft)}>Edit a copy</Button>
      <Button size="small" tone="line" disabled={busy} onClick={()=>{
        if(confirm('Remove this version from this browser? Public posts will stay online.')) void change(()=>remove(r.id));
      }}>Remove</Button>
    </div>
    {r.publication ? r.publication.host===pb?.baseURL ? <LinkButton href={r.publication.url}>Open public post</LinkButton> :
      <span className="small dim">Published on {new URL(r.publication.host,location.href).host}</span> :
      r.approved && (pb && account ? <Button tone="line" disabled={busy||!url} onClick={()=>ask(true)}>Review for publishing</Button> :
        <LinkButton href="#/community/cloud">Connect Community to publish</LinkButton>)}
    {open && <Publish key={pb?.baseURL+'-'+account?.id} result={r} url={url} onClose={()=>ask(false)} store={store}/>}
  </article>;
}
