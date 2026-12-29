import { Button, Field, Segments, Switch } from '@openhiggsfield/ui';
import { useEffect, useState } from 'react';
import { MediaButton, MediaSlot } from '../../../kit/media-pick.tsx';
import { toMedia, type Media } from '../../../kit/media.ts';
import { applyProduct, fresh, productAddress, replaceProduct, sameProduct, translation, type Draft, type Photo, type Product } from './document.ts';
import ProductImport from './import.tsx';

type Change = (next:Draft, group?:string)=>void;
interface Props {draft:Draft; change:Change}
function take(media: Media):Photo {
  URL.revokeObjectURL(media.url);
  return {blob:media.blob,name:media.name};
}
function Upload({label,item,onChange,sound=false}:{label:string;item?:Photo;onChange:(value?:Photo)=>void;sound?:boolean}) {
  const [media,set] = useState<Media>();
  useEffect(()=>{
    const m = item && toMedia(item.blob,item.name);
    set(m);
    return ()=>{ if (m) URL.revokeObjectURL(m.url); };
  },[item]);
  return <MediaSlot accept={sound?'audio':'image'} label={label} value={media} onChange={m=>onChange(m ? take(m) : undefined)}/>;
}

export function ProductFields({draft:d,change,link}:{link:boolean}&Props) {
  const p=d.product;
  const update=(key:'name'|'description'|'price'|'link',text:string)=>change(replaceProduct(d,{
    ...p, [key]:text, corrections:{...p.corrections,[key]:true},
  }),key);
  const select=(product:Product)=>change({...replaceProduct(d,product),selected:[]});
  const saved=d.products.findIndex(item=>sameProduct(item,p));
  const website=productAddress(p.link);
  const save=()=>{
    const products=saved===-1 ? [...d.products,p] : d.products.with(saved,p);
    change({...d,products,selected:d.selected.filter(i=>i!==saved)});
  };
  return <section className="stack">
    <div className="row between wrap">
      <h2>Product</h2>
      <span className="row small">Lock product <Switch label="Lock product" on={d.locked} onChange={locked=>change({...d,locked,selected:[]})}/></span>
    </div>
    {d.locked ? <p className="small dim">All versions will use {p.name || 'this product'}. Unlock to make changes.</p> :
      <details open={link || undefined} className="ad-more"><summary>Use a product link or saved page</summary>
        <ProductImport onWebsite={url=>update('link',url)}
          onApply={(item,photo)=>change({...applyProduct(d,item,photo),selected:[],format:link?'video':d.format})}/>
      </details>}
    <fieldset className="stack" disabled={d.locked} inert={d.locked}>
      <div className="ad-product">
        <Upload label="Product photo" item={p.photo} onChange={photo=>change(replaceProduct(d,{...p,photo}))}/>
        <div className="stack">
          <Field label="Product name"><input className="input" maxLength={120} value={p.name} placeholder="River clay mug" onChange={e=>update('name',e.target.value)}/></Field>
          <Field label="Price on the ad"><input className="input" maxLength={32} value={p.price} placeholder="Optional, with currency" onChange={e=>update('price',e.target.value)}/></Field>
        </div>
      </div>
      <Field label="Product details"><textarea className="input" rows={2} maxLength={600} placeholder="Small-batch stoneware with a satin glaze" value={p.description} onChange={e=>update('description',e.target.value)}/></Field>
      <Field label="Product website"><input className="input" type="url" maxLength={2048} placeholder="Optional · https://…" value={p.link}
        onChange={e=>update('link',e.target.value.trim())}/></Field>
      {p.link && <span className="small dim">{website ? (d.format==='video'?'End card website · ':'Website · ')+website.hostname : 'Use a public https:// link without a login.'}
        {' '}<button className="chip" onClick={()=>update('link','')}>Remove website</button></span>}
      <div className="row wrap">
        <Button size="small" disabled={!p.name.trim()||!p.photo||!!p.link&&!website} onClick={save}>{saved!==-1?'Update saved product':'Save product'}</Button>
        <Button size="small" tone="line" onClick={()=>select(fresh().product)}>New product</Button>
      </div>
      {d.products.length>0 && <div className="stack">
        <p className="dim small">Open a saved product or include others in the same batch.</p>
        {d.products.map((item,i)=><div key={i} className="row wrap">
          <Button size="small" onClick={()=>select(item)}>{item.name}</Button>
          {i!==saved && <label className="small"><input type="checkbox" checked={d.selected.includes(i)}
            onChange={e=>change({...d,selected:e.target.checked?[...d.selected,i]:d.selected.filter(n=>n!==i)})}/> Include</label>}
          <Button size="small" tone="plain" onClick={()=>change({...d,products:d.products.toSpliced(i,1),selected:d.selected.filter(n=>n!==i).map(n=>n>i?n-1:n)})}>Forget</Button>
        </div>)}
      </div>}
    </fieldset>
  </section>;
}

export function BrandFields({draft:d,change,expanded}:Props & {expanded:boolean}) {
  const k=d.kit;
  const store=()=>{
    const i=d.kits.findIndex(kit=>kit.name===k.name);
    change({...d,kits:i===-1?[...d.kits,k]:d.kits.with(i,k)});
  };
  return <details open={expanded || undefined} className="ad-more">
    <summary>Brand kit{ k.name && ' · '+k.name }</summary>
    <div className="stack">
      <div className="ad-product">
        <Upload label="Brand logo" item={k.logo} onChange={logo=>change({...d,kit:{...k,logo}})}/>
        <div className="stack">
          <Field label="Brand name"><input className="input" value={k.name} maxLength={60} onChange={e=>change({...d,kit:{...k,name:e.target.value}},'brand')}/></Field>
          <div className="row wrap">
            <Field label="Accent"><input type="color" value={k.accent} onChange={e=>change({...d,kit:{...k,accent:e.target.value}},'accent')}/></Field>
            <Field label="Typeface"><select className="input" value={k.font} onChange={e=>change({...d,kit:{...k,font:e.target.value}})}>
              {['Inter','Georgia','Arial','monospace'].map(font=><option key={font}>{font}</option>)}
            </select></Field>
          </div>
        </div>
      </div>
      <small className="dim">A logo replaces the brand name on the card.</small>
      <div className="row wrap">
        <Button size="small" onClick={store} disabled={!k.name.trim()}>{d.kits.some(x=>x.name===k.name)?'Update kit':'Save kit'}</Button>
        <Button size="small" tone="line" onClick={()=>change({...d,kit:fresh().kit})}>New kit</Button>
      </div>
      {d.kits.map((kit,i)=><div key={i} className="row wrap">
        <Button size="small" onClick={()=>change({...d,kit})}><i style={{background:kit.accent}} className="ad-swatch"/>{kit.name}</Button>
        <Button size="small" tone="plain" onClick={()=>change({...d,kits:d.kits.toSpliced(i,1)})}>Forget</Button>
      </div>)}
    </div>
  </details>;
}

function ProductTranslation({draft:d,change,language}:Props & {language:string}) {
  const p=d.product;
  const current=translation(p,language);
  const update=(key:'name'|'description'|'price',value:string)=>{
    const translations=(p.translations ?? []).filter(entry=>entry!==current);
    const next={...current,language,[key]:value};
    if (next.name || next.description || next.price) translations.push(next);
    change(replaceProduct(d,{...p,translations}),'translation-'+language+'-'+key);
  };
  if (!language || !p.name || (d.locked && !current)) return null;
  return <details className="ad-more">
    <summary>Product wording for {language}</summary>
    <fieldset disabled={d.locked} className="stack">
      <small className="dim">{d.locked ? 'Unlock the product to change these values.' :
        'These values apply only to '+p.name+' in '+language+'. Leave a field empty to keep the original.'}</small>
      <Field label="Local name"><input className="input" maxLength={120} value={current?.name ?? ''} placeholder={p.name}
        onChange={e=>update('name',e.target.value)}/></Field>
      <Field label="Local price with currency"><input className="input" maxLength={32} value={current?.price ?? ''} placeholder={p.price}
        onChange={e=>update('price',e.target.value)}/></Field>
      <Field label="Local description"><textarea className="input" rows={2} maxLength={600}
        value={current?.description ?? ''} placeholder={p.description} onChange={e=>update('description',e.target.value)}/></Field>
    </fieldset>
  </details>;
}

export function CopyFields({draft:d,change}:Props) {
  return <section className="stack">
    <h2>Words and languages</h2>
    <p className="small dim">Each opening line makes another version. Use {'{product}, {detail}, {price}, {brand} or {presenter}'} to fill in values from each selection.</p>
    {d.copies.map((c,i)=>{
      const update=(k:keyof typeof c,value:string)=>change({...d,copies:d.copies.with(i,{...c,[k]:value})},'copy'+i+k);
      return <div className="stack ad-copy" key={i}>
        <Field label="Opening lines"><textarea className="input" rows={2} maxLength={800} value={c.hooks} onChange={e=>update('hooks',e.target.value)}/></Field>
        <Field label="Supporting line"><input className="input" maxLength={200} value={c.details} onChange={e=>update('details',e.target.value)}/></Field>
        <div className="ad-pair">
          <Field label="Local offer"><input className="input" maxLength={50} value={c.offer} onChange={e=>update('offer',e.target.value)}/></Field>
          <Field label="Call to action"><input className="input" maxLength={48} value={c.action} onChange={e=>update('action',e.target.value)}/></Field>
        </div>
        <Field label="Language"><input className="input" maxLength={36} value={c.language} onChange={e=>update('language',e.target.value)}/></Field>
        <ProductTranslation draft={d} change={change} language={c.language.trim()}/>
        {d.copies.length>1 && <Button size="small" onClick={()=>change({...d,copies:d.copies.toSpliced(i,1)})}>Remove language</Button>}
      </div>;
    })}
    <Button size="small" tone="line" onClick={()=>change({...d,copies:[...d.copies,{...d.copies[0]!,language:'',hooks:''}]})}>Add your own translation</Button>
  </section>;
}

export function PresenterFields({draft:d,change}:Props) {
  return <section className="stack">
    <div className="row between wrap">
      <h2>Presenters</h2>
      <MediaButton accept="image" label="Add presenter photos" many onPick={items=>change({...d,presenters:[...d.presenters,...items.map(take)]})}>Add portraits</MediaButton>
    </div>
    <p className="dim small">{d.format==='picture'?'Each portrait appears beside the product.':'Each portrait opens a video before the product card.'} Only use pictures you have permission to share.</p>
    {d.presenters.length>0 && <>
      <div className="ad-people">{d.presenters.map((item,i)=><div key={i}>
        <Upload label={'Presenter '+(i+1)} item={item} onChange={p=>change({...d,presenters:p?d.presenters.with(i,p):d.presenters.toSpliced(i,1)})}/>
        <input className="input" aria-label={'Presenter '+(i+1)+' name'} value={item.name} maxLength={72}
          onChange={e=>change({...d,presenters:d.presenters.with(i,{...item,name:e.target.value})},'person'+i)}/>
      </div>)}</div>
      <label className="small"><input type="checkbox" checked={d.withSolo} onChange={e=>change({...d,withSolo:e.target.checked})}/> Also make a product-only version</label>
    </>}
  </section>;
}
export function Formats({draft:d,change}:Props) {
  return <section className="stack">
    <Segments label="Ad format" value={d.format} options={[[ 'picture','Picture'],['video','Video']]} onChange={format=>change({...d,format})}/>
    {d.format==='video' && <>
      <Field label="Video length"><select className="input" value={d.seconds} onChange={e=>change({...d,seconds:Number(e.target.value)})}>
        {[4,6,10,15].map(s=><option key={s} value={s}>{s} seconds</option>)}
      </select></Field>
      <Upload sound label="Voice recording" item={d.narration} onChange={narration=>change({...d,narration})}/>
      <small className="dim">A recording plays from the start and ends with the video. Leave it empty for a silent ad.</small>
    </>}
    <div className="row wrap">{(['frame','overlay'] as const).map(layout=>
      <button key={layout} className="chip" aria-pressed={d.layout===layout} onClick={()=>change({...d,layout})}>{layout==='frame'?'Print border':'Full photo'}</button>)}</div>
    <div className="row wrap">{(['4:5','9:16','1:1','16:9'] as const).map(r=>
      <button className="chip" key={r} aria-pressed={d.ratios.includes(r)}
        onClick={()=>change({...d,ratios:d.ratios.includes(r)?d.ratios.filter(a=>a!==r):[...d.ratios,r]})}>{r}</button>)}</div>
  </section>;
}
