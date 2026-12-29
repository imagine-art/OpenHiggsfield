import { Empty, LinkButton, Spinner, Toasts } from '@openhiggsfield/ui';
import { Component, Suspense, useEffect, useLayoutEffect, type ReactNode } from 'react';
import { featureById } from '../features.ts';
import { useRoute } from '../kit/router.ts';
import { Approval } from '../kit/approval.tsx';
import { SourceDialog } from '../kit/source-dialog.tsx';
import { Footer } from './footer.tsx';
import { Header } from './header.tsx';
import { MobileDock } from './dock.tsx';

/** One broken page must not take the rest of the app with it. */
class Guard extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {}; static getDerivedStateFromError(error: Error) { return { error }; }
  override render() { return this.state.error ? <Empty title="This page stopped working" action={<button type="button" className="btn btn-soft" onClick={() => window.location.reload()}>Reload</button>}>{this.state.error.message}</Empty> : this.props.children; }
}
import { useLanguage } from '../kit/language.ts';
// Cache only discovery pages. Saving the scroll positions after the next page mounts
// would lose the position whenever that page is shorter.
const positions = new Map<string, {top:number;rails:number[]}>();
function ScrollPosition({path}:{path:string}){
  useLayoutEffect(()=>{
    const remember = ['home','apps','studios','effects','community','canvas'].includes(path);
    const rails = Array.from(document.querySelectorAll<HTMLElement>('main .launch,main .scroller'));
    const old = positions.get(path);
    window.scrollTo(0,old?.top ?? 0);
    if(!remember)return;
    rails.forEach((rail,i)=>{rail.scrollLeft=old?.rails[i]??0;});
    const store=()=>positions.set(path,{top:window.scrollY,rails:rails.map(r=>r.scrollLeft)});
    window.addEventListener('scroll',store,true);
    return ()=>window.removeEventListener('scroll',store,true);
  },[path]);
  return null;
}
export function App() {
  useLanguage();
  const route = useRoute(); const id = route.path[0] ?? 'home'; const feature = featureById(id); const frame = feature?.frame ?? 'site';
  useEffect(() => { document.title = id === 'home' || !feature ? 'OpenHiggsfield' : `${feature.name} · OpenHiggsfield`; }, [id, route.path.join('/')]);
  const Page = feature?.page; const body = Page ? <Page key={['image', 'video', 'library', 'community', 'image-editing', 'influencer', 'motion', 'layers'].includes(id) ? id + route.query.toString() : id} path={route.path.slice(1)} query={route.query} /> : <Empty page title="There is no page here" action={<LinkButton href="#/">Go home</LinkButton>}>The address may be old or mistyped.</Empty>;
  // Choosing another look changes the active effect on the same local media.
  // Remounting here would release the file URL and discard the selection.
  const boundary = id === 'effects' && route.path[1] === 'looks' ? 'effects/looks' : route.path.join('/');
  const dock = ['home', 'community', 'library', 'profile', 'learn', 'gpu', 'pricing', 'sources', 'audio', 'apps'].includes(id)
    || (['canvas', 'studios', 'effects'].includes(id) && route.path.length === 1);
  return <><a className="skip"  href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>{frame !== 'full' && <Header current={id} />}<main id="main" tabIndex={-1} className={`frame-${frame}`}><Guard key={boundary}><Suspense fallback={<div className="page-wait"><Spinner size={22} /></div>}>{body}<ScrollPosition path={route.full||'home'}/></Suspense></Guard></main>{(frame === 'site' || (['image','video'].includes(route.full) && !route.query.size)) && <Footer />}{dock && <MobileDock current={id} />}<SourceDialog /><Approval /><Toasts /></>;
}
