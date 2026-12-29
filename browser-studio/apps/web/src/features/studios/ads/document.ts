import { createStore, get, update, values, set, del } from 'idb-keyval';
import { scriptAfterChange } from './fuobe/ad-script.ts';
import type { AdLayout, AdRatio } from './fuobe/layout.ts';
import type { productsFromPage } from './fuobe/product.ts';

export interface Photo { name: string; blob: Blob }
export interface Kit { name: string; accent: string; font: string; logo?: Photo }
export interface Translation { language:string; name?:string; description?:string; price?:string }
export interface Product {
  name: string; price: string; description: string; link: string; sourceFile?:string; photo?: Photo;
  sourceURL?: string; sourceItem?: string;
  translations?:Translation[];
  corrections?: Partial<Record<'name' | 'description' | 'price' | 'link',boolean>>;
}
export interface Copy {
  language: string; hooks: string; details: string; offer: string; action: string;
}
export interface Draft {
  product: Product; locked: boolean; products: Product[]; selected: number[];
  presenters: Photo[]; withSolo: boolean; kit: Kit; kits: Kit[];
  copies: Copy[]; ratios: AdRatio[]; layout: AdLayout; format: 'picture'|'video';
  narration?: Photo; seconds: number;
}
export interface Variant {
  product: Product; presenter?: Photo; copy: Copy; hook: string; ratio: AdRatio; kit: Kit;
  layout: AdLayout; format: Draft['format']; narration?: Photo; seconds: number;
}
export interface Result {
  id: string; date: number; draft: Draft; media: Blob;
  approved: boolean; publication?: { url: string; host: string; at: number };
}
export function fresh(video = false): Draft {
  return {
    product: { name: '', description: '', price:'', link:'' },
    products: [], locked: false, selected: [], presenters: [], withSolo: false,
    kit:{ name:'', accent:'#bce746',font:'Inter' }, kits:[],
    copies:[{language:'English', hooks:'Meet {product}', details:'{detail}', offer:'{price}', action:'See the collection'}],
    ratios:['4:5'], layout:'frame', format: video ? 'video' : 'picture', seconds:6,
  };
}
export type Imported = ReturnType<typeof productsFromPage>[number] & Pick<Product,'corrections'|'sourceFile'|'sourceItem'>;
export function productAddress(text:string) {
  try {
    const address = new URL(text);
    if (address.protocol==='https:' && !address.username && !address.password && !address.port) return address;
  } catch { /* Keep the entered text editable until it is complete. */ }
}
export function applyProduct(d: Draft, found: Imported, photo?: Photo): Draft {
  if (d.locked) return d;
  // Re-reading the same product can fill gaps but cannot undo a correction.
  const matches = (item:Product) => item.sourceItem===found.sourceItem && (found.url
    ? (item.sourceURL ?? item.link) === found.url
    : !!found.sourceFile && found.sourceFile === item.sourceFile);
  const saved = d.products.filter(matches);
  const old = matches(d.product) ? d.product : saved.length===1 ? saved[0] : saved.find(item=>item.name===found.name);
  const keep = (key: 'name'|'description'|'price'|'link', text: string) =>
    scriptAfterChange(old?.[key] ?? null, Boolean(old?.corrections?.[key] && !found.corrections?.[key])) ?? text;
  return {...d, product: {
    name: keep('name', found.name),
    description: keep('description',found.description ?? ''),
    price: keep('price',found.price == null ? '' : [found.currency,found.price].filter(v=>v!=null && v!=='').join(' ')),
    link: keep('link', found.url), sourceURL:found.url, sourceFile:found.sourceFile, sourceItem:found.sourceItem,
    photo: photo ?? old?.photo,
    corrections: {...old?.corrections, ...found.corrections},
    translations: old?.translations,
  }, kit: d.kit.name || d.kit.logo ? d.kit : {...d.kit, name:found.brand, accent: found.accent ?? d.kit.accent} };
}
export function replaceProduct(d: Draft, product: Product): Draft {
  return d.locked ? d : {...d, product};
}
export const sameProduct = (a:Product,b:Product) => a.name===b.name && a.link===b.link;
export function translation(product:Product, language:string) {
  return product.translations?.find(entry=>entry.language.trim().toLowerCase()===language.trim().toLowerCase());
}
export function productText({product,copy}:Variant) {
  const local=translation(product,copy.language);
  return {
    name:local?.name?.trim() || product.name,
    price:local?.price?.trim() || product.price,
    description:local?.description?.trim() || product.description,
  };
}
export function lines(text: string) {
  return [...new Set(text.split(/\r?\n/).map(t=>t.trim()).filter(Boolean))];
}
export function variants(d: Draft): Variant[] {
  const products = [d.product, ...(!d.locked ? d.products.filter((item,i)=>d.selected.includes(i) && !sameProduct(item,d.product)) : [])];
  const presenters = d.presenters.length && !d.withSolo ? d.presenters : [undefined,...d.presenters];
  const out: Variant[] = [];
  for (const product of products) for (const presenter of presenters) for (const copy of d.copies) {
    for (const hook of lines(copy.hooks)) for (const ratio of d.ratios) {
      out.push({product,presenter,copy,hook,ratio,kit:d.kit,layout:d.layout,format:d.format,
        seconds:d.seconds,narration:d.format==='video' ? d.narration : undefined});
      if (out.length > 24) return out;
    }
  }
  return out;
}
export function words(v: Variant) {
  const { kit, presenter, copy } = v;
  const product = productText(v);
  const fields: Record<string,string> = {
    product: product.name, price: product.price, detail: product.description, brand: kit.name,
    presenter: presenter?.name.replace(/\.[^.]+$/,'') ?? '',
  };
  const fill = (str: string) => str.replace(/\{(product|price|detail|brand|presenter)\}/g, (_,k:string)=>fields[k]!).trim();
  return { hook:fill(v.hook), details:fill(copy.details), offer:fill(copy.offer), action:fill(copy.action) };
}
export function validate(d: Draft, batch = variants(d)) {
  if (!d.product.name.trim()) return 'Name the product first.';
  if (!d.product.photo) return 'Choose a product photo or try the example.';
  if (!d.ratios.length) return 'Select at least one size.';
  if (d.copies.some(c => !c.language.trim() || !lines(c.hooks).length)) return 'Add a language and opening line to each version.';
  const broken = batch.find(v => v.product.link && !productAddress(v.product.link));
  if (broken) return 'Enter a public https:// website for '+broken.product.name+' or leave it blank.';
  if (batch.some(v => !words(v).hook)) return 'An opening line is empty. Fill in its missing details.';
  if (batch.length>24) return 'Choose fewer sizes, people or lines to make up to 24 ads together.';
  return '';
}
export function editVersion(v: Variant, d: Draft): Draft {
  return { ...d, product: v.product, kit:v.kit, products:[], kits:[], presenters:v.presenter ? [v.presenter] : [],
    withSolo:false, selected:[], ratios:[v.ratio], copies:[{...v.copy,hooks:v.hook}],
    seconds:v.seconds, narration:v.narration, format:v.format, layout:v.layout };
}
export function publicationFile(result: Result) {
  if (!result.approved) throw Error('Approve this version first.');
  return result.media;
}

const space = () => createStore('openhiggsfield-ad-library','ads');
const results = () => createStore('openhiggsfield-ad-renders','renders');
let draftsDB: ReturnType<typeof space> | undefined;
let filesDB: ReturnType<typeof results> | undefined;
export interface Stored { draft: Draft; revision: number; preview?:number }
let saving: Promise<unknown> = Promise.resolve();
export async function savedProducts() {
  await saving;
  const saved = await get<Stored>('current',draftsDB ??= space());
  return saved?.draft.products ?? [];
}
export async function loadAds() {
  await saving;
  const [current, history] = await Promise.all([
    get<Stored>('current',draftsDB ??= space()), values<Result>(filesDB ??= results()),
  ]);
  return {current, history:history.sort((a,b)=>b.date-a.date)};
}
export function saveDraft(draft: Draft, revision: number, preview=0) {
  const pending = saving.then(()=>update<Stored>('current', old=>{
    if ((old?.revision ?? 0) !== revision) throw Error('Another tab changed the ad. Reopen it before editing.');
    return {draft, revision:revision+1,preview};
  }, draftsDB ??= space()));
  saving = Promise.allSettled([pending]); // The caller reports a failed save. The next one must still run.
  return pending;
}
export async function saveResult(result: Result) {
  await set(result.id,result,filesDB ??= results());
}
export async function removeResult(id: string) {
  await del(id,filesDB ??= results());
}
