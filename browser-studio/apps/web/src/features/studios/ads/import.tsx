import { Button } from '@openhiggsfield/ui';
import { useEffect, useRef, useState } from 'react';
import { launcher } from '../../../kit/launcher.ts';
import { picture } from '../../../kit/media.ts';
import { productAddress, type Imported, type Photo } from './document.ts';
import { productsFromPage } from './fuobe/product.ts';
import './import.css';

interface MovieText {topic:string; promise:string}
interface Props {
  onApply:(product: Imported, photo?:Photo) => void;
  onWebsite?:(url:string)=>void;
  movie?: {
    source:string;
    extract:(html:string)=>MovieText;
    useText:(text:MovieText)=>void;
  };
}

function helper() {
  if (launcher || location.protocol !== 'http:' || !['localhost','127.0.0.1'].includes(location.hostname)) return;
  if (!import.meta.env.DEV) return ['/', '/index.html'].includes(location.pathname) ? location.origin : undefined;
  const port = import.meta.env.VITE_HELPER_PORT ?? '4747';
  if (/^\d{1,5}$/.test(port)) return 'http://127.0.0.1:' + port;
}

function productURL(raw: string) {
  const link = productAddress(raw);
  if (!link) throw Error('Use a public product link beginning with https:// and without a login.');
  link.hash = '';
  return link.href;
}

async function read(url: string, signal: AbortSignal, photo = false) {
  const origin = helper();
  if (!origin) throw Error('Open the local studio to read a link, or choose a saved page.');
  const body = JSON.stringify({url:productURL(url), ...(photo && {picture:true})});
  const problem = photo ? 'Could not get this photo. Use the details and upload a picture yourself.' :
    'Could not read the store page. Choose a saved page or enter the details by hand.';
  const response = await fetch(origin + '/api/product', {
    method:'POST', headers:{'content-type':'application/json'}, body, signal, redirect:'error',
    credentials:'omit', referrerPolicy:'strict-origin', cache:'no-store',
  }).catch(() => { throw Error(signal.aborted ? 'Stopped.' : problem); });
  if (!response.ok) throw Error(problem);
  return response;
}

function savedPage(file: File, signal: AbortSignal):Promise<string> {
  if (file.size > 2_000_000) throw Error('Choose a saved HTML page up to 2 MB.');
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    signal.addEventListener('abort', () => reader.abort(), {once:true});
    reader.onabort = () => reject(Error('Stopped.'));
    reader.onerror = () => reject(Error('Could not read this file. Save the page again or enter the details below.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(file);
  });
}

function Preview({ photo }: {photo: Photo}) {
  const [url, show] = useState<string>();
  useEffect(() => {
    const link = URL.createObjectURL(photo.blob);
    show(link);
    return () => URL.revokeObjectURL(link);
  }, [photo]);
  return url ? <img alt="Selected product" src={url}/> : null;
}

export default function ProductImport({onApply,onWebsite,movie}:Props) {
  const [address, edit] = useState('');
  const url = movie?.source ?? address;
  const [excerpt, keep] = useState<MovieText>();
  const [matches, list] = useState<Imported[]>([]);
  const [index, choose] = useState(0);
  const [image, select] = useState(0);
  const [photo, show] = useState<Photo>();
  const [error, report] = useState('');
  const [busy, setBusy] = useState('');
  const operation = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => operation.current?.abort(), []);
  const local = helper();
  const found = matches[index];
  const source = found?.images[image];
  const text = found ? {topic:found.name, promise:found.description || excerpt?.promise || ''} : excerpt;

  function reset(rows: Imported[]) {
    list(rows); choose(0); select(0); show(undefined); report(''); keep(undefined);
  }
  async function run(label: string, work:(signal:AbortSignal)=>Promise<void>) {
    operation.current?.abort();
    const task = new AbortController();
    operation.current = task;
    setBusy(label); report('');
    try { await work(task.signal); }
    catch (e) { if (!task.signal.aborted) report(e instanceof Error ? e.message : 'Try again or enter the details by hand.'); }
    finally { if (operation.current === task) { operation.current = undefined; setBusy(''); } }
  }
  function load(file?: File) {
    reset([]);
    void run('Reading product details…',async signal => {
      let html:string, base:string|undefined;
      if (file) html = await savedPage(file,signal);
      else {
        const response = await read(url,signal);
        let data: { html?: unknown; url?: unknown } | undefined;
        try { data = await response.json(); } catch { data = undefined; }
        if (typeof data?.html !== 'string' || typeof data.url !== 'string') throw Error('No product page returned. Choose a saved page or enter details below.');
        html = data.html; base = productURL(data.url);
      }
      signal.throwIfAborted();
      const rows = productsFromPage(html,base);
      let copy:MovieText|undefined;
      if (movie && rows.length <= 1 && !rows[0]?.description) {
        // A store may have just an article, or only a structured product listing.
        try { copy = movie.extract(html); } catch { /* The product may still be usable. */ }
      }
      if (!rows.length && !copy) throw Error('No product details found. Choose another page or enter them by hand.');
      // Different catalog items may share a page address. Match the original name
      // only on shared pages so a correction never carries over to its neighbour.
      reset(rows.map(row => ({
        ...row, sourceFile:file?.name,
        sourceItem:rows.some(other=>other!==row && other.url===row.url) ? row.name : undefined,
      })));
      keep(copy);
    });
  }
  function fetchPhoto(link:string) {
    void run('Loading photo…',async signal => {
      const response = await read(link,signal,true);
      const blob = await response.blob();
      if (!blob.size || blob.size > 10_000_000 || !/^image\/(jpeg|png|webp|avif)$/.test(blob.type))
        throw Error('Choose a JPEG, PNG, WebP or AVIF picture up to 10 MB.');
      signal.throwIfAborted();
      const bitmap = await picture(blob);
      bitmap.close();
      signal.throwIfAborted();
      show({name:'Product.' + blob.type.slice(6),blob});
    });
  }
  return <div className="ad-import stack">
    {local ? <>
      {!movie && <label className="stack small">Product link
        <input type="url" className="input" placeholder="https://shop.example/products/mug" value={url} disabled={!!busy}
          onChange={e => { edit(e.target.value); reset([]); }}/>
      </label>}
      <Button size="small" disabled={!!busy || !url.trim()} onClick={() => load()}>{movie ? 'Read store details' : 'Read link'}</Button>
      {onWebsite && !busy && !found && productAddress(url) &&
        <Button size="small" tone="line" onClick={()=>{
          onWebsite(productURL(url)); edit(''); reset([]);
        }}>Use as website and enter details by hand</Button>}
    </> : <p className="dim small">{movie ?
      'Reading a price or photo from a link needs the local studio. Import a saved page here and add your own photo in the ad editor.' :
      'Reading a store link needs the local studio. You can read a saved page here or enter the details below.'}</p>}
    <label className="stack small">Read a saved page · HTML up to 2 MB
      <input type="file" aria-label="Read saved page" accept=".html,.htm,text/html" disabled={!!busy} onChange={e => {
        const file = e.target.files?.[0]; e.target.value = '';
        if (file) { edit(''); load(file); }
      }}/>
    </label>
    {busy && <div className="row wrap"><span role="status">{busy}</span><Button size="small" onClick={() => {
      operation.current?.abort(); operation.current = undefined; setBusy(''); report('Stopped. Your ad is unchanged.');
    }}>Cancel</Button></div>}
    {error && <p className="small" role="alert">{error}</p>}
    {found && <>
      {matches.length > 1 && <label className="stack small">Choose a product
        <select className="input" disabled={!!busy} value={index} onChange={e => {
          choose(Number(e.target.value)); select(0); show(undefined); report('');
        }}>{matches.map((p,i) => <option key={i} value={i}>{i+1}. {p.name}</option>)}</select>
      </label>}
      <div className="stack ad-import-review">
        <strong>{found.name}</strong>
        {found.brand && <span>{found.brand}</span>}
        {found.price != null && <span>{found.currency} {found.price}</span>}
        {found.description && <p className="small">{found.description}</p>}
        {found.url && <span className="dim small">{found.url}</span>}
        {local && source && <>
          <label className="stack small">Available photos
            <select className="input" disabled={!!busy} value={image} onChange={e => {
              select(Number(e.target.value)); show(undefined); report('');
            }}>{found.images.map((link,i) => <option key={i} value={i}>Photo {i+1} · {new URL(link).hostname}</option>)}</select>
          </label>
          {photo ? <><Preview photo={photo}/><Button size="small" onClick={() => show(undefined)}>Remove photo</Button></> :
            <Button size="small" disabled={!!busy} onClick={() => fetchPhoto(source)}>Load photo</Button>}
        </>}
        <small className="dim">{movie ? 'Select “Use details” to open this product in the video ad editor.' : 'Review and edit these details in the ad.'} Only use photos you have permission to use.</small>
        <Button tone="lime" disabled={!!busy} onClick={() => { onApply(found,photo); reset([]); }}>Use details</Button>
      </div>
    </>}
    {movie && text && <>
      {!found && <p className="small dim">Only page text found. You can still use it for your movie.</p>}
      <Button size="small" disabled={!!busy} onClick={() => {
        movie.useText({topic:text.topic.slice(0,140),promise:text.promise.slice(0,500)});
      }}>Copy text into this movie</Button>
    </>}
  </div>;
}
