// Adapted from workingprototype/Fuobe bad7364c, MIT (licenses/fuobe.txt).
// Product fields from src/server/brand.ts. parse5 reads inert HTML, without loading
// images, running site scripts or inserting imported markup into the document.
import { parse, parseFragment, type DefaultTreeAdapterTypes as Tree } from 'parse5';
const MAX_PRODUCT_IMAGES = 5;
function* nodes(root: Tree.Node) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    yield node;
    if ('childNodes' in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
    }
  }
}
function words(root: Tree.Node) {
  let text = '';
  for (const n of nodes(root)) {
    if ('value' in n && n.nodeName === '#text') text += n.value+' ';
  }
  return text.trim();
}
const clean = (s: string, max = 400) => s.replace(/\s+/g,' ').trim().slice(0,max);
const stripHtml = (s: string) => clean(words(parseFragment(s)), 600);
function resolve(href: string | undefined, base: string): string | null {
  if (!href || href.startsWith("data:") || href.startsWith("javascript:") || href.startsWith("#")) return null;
  try {
    const u = new URL(href.trim(), base);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && u.hostname !== "offline.invalid" ? u.toString() : null;
  } catch {
    return null;
  }
}

type Json = Record<string, unknown>;

const typeOf = (o: Json): string[] => (Array.isArray(o["@type"]) ? (o["@type"] as string[]) : [String(o["@type"] ?? "")]).map((t) => String(t).toLowerCase());
const str = (v: unknown): string => (typeof v === "string" ? v : v && typeof v === "object" && typeof (v as Json).name === "string" ? ((v as Json).name as string) : "");

function urlsOf(v: unknown, depth = 0): string[] {
  if (!v || depth > 5) return [];
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.slice(0,5).flatMap(item => urlsOf(item,depth+1));
  if (typeof v === "object") {
    const o = v as Json;
    return urlsOf(o.url ?? o.contentUrl ?? o["@id"],depth+1);
  }
  return [];
}

export interface ProductDraft {
  name: string;
  description?: string;
  price?: number | null;
  currency?: string | null;
  url?: string;
  /** We only fetch a photo on request. */
  images: string[];
  brand?: string;
  sellingPoints?: string[];
  audience?: string;
}

const priceOf = (v: unknown): number | null => {
  if (typeof v === 'string') {
    // Store pages use both 1,299.95 and 1.299,95. Leave ranges for manual review.
    const amount = v.trim().replace(/^[\p{L}\p{Sc}\s]+|[\p{L}\p{Sc}\s]+$/gu,'').replace(/\s/g,'');
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(amount))
      v = Number(amount.replaceAll('.','').replace(',','.'));
    else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(amount))
      v = Number(amount.replaceAll(',',''));
    else if (/^\d+(?:[.,]\d+)?$/.test(amount)) v = Number(amount.replace(',','.'));
  }
  const n = typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};

function offerOf(v: unknown): { price: number | null; currency: string | null } {
  const o = (Array.isArray(v) ? v[0] : v) as Json | undefined;
  if (!o || typeof o !== "object") return { price: null, currency: null };
  return { price: priceOf(o.price ?? o.lowPrice ?? (o.priceSpecification as Json | undefined)?.price), currency: str(o.priceCurrency) || null };
}

/** Products in JSON-LD (Product, ProductGroup, and Products inside an ItemList). */
export function jsonLdProducts(blocks: Json[], base: string): ProductDraft[] {
  const out: ProductDraft[] = [];
  for (const o of blocks) {
    const types = typeOf(o);
    if (!types.some((t) => t === "product" || t === "productgroup")) continue;
    const name = clean(str(o.name), 140);
    if (!name || out.some((p) => p.name === name)) continue;
    const { price, currency } = offerOf(o.offers);
    out.push({
      name,
      description: stripHtml(str(o.description)),
      price,
      currency,
      url: resolve(str(o.url) || undefined, base) ?? undefined,
      images: urlsOf(o.image)
        .map((u) => resolve(u, base))
        .filter((u): u is string => !!u)
        .slice(0, MAX_PRODUCT_IMAGES),
      brand: clean(str(o.brand), 80) || undefined,
    });
  }
  return out;
}

export function productsFromPage(html: string, source = 'https://offline.invalid/') {
  if (html.length > 2_000_000) throw Error('Choose an HTML file smaller than 2 MB.');
  const tags = new Map<string, string>();
  const blocks: Json[] = [];
  let title = '', heading = '';
  function collect(value: unknown, depth = 0) {
    if (depth > 12 || blocks.length >= 300 || !value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const child of value) collect(child, depth + 1);
      return;
    }
    const record = value as Json;
    blocks.push(record);
    for (const key of ['@graph','itemListElement','item','mainEntity','hasVariant']) collect(record[key], depth + 1);
  }
  for (const node of nodes(parse(html))) {
    if (!('tagName' in node)) continue;
    if (node.tagName === 'title' && !title) title = words(node);
    if (node.tagName === 'h1' && !heading) heading = words(node);
    if (!['script','meta'].includes(node.tagName)) continue;
    const attr = Object.fromEntries(node.attrs.map(a => [a.name,a.value]));
    if (node.tagName === 'script' && attr.type?.toLowerCase().split(';')[0]?.trim() === 'application/ld+json') {
      try { collect(JSON.parse(words(node))); } catch { /* Other blocks may still have a product. */ }
    } else if (attr.content) {
      const key = (attr.property ?? attr.name ?? attr.itemprop ?? '').toLowerCase();
      if (key && !tags.has(key)) tags.set(key, attr.content.trim());
    }
  }
  const meta = (...keys: string[]) => keys.map(k => tags.get(k)).find(Boolean) ?? '';
  const photo = resolve(meta('og:image:secure_url','og:image','twitter:image'),source);
  const name = clean(meta('og:title','twitter:title') || heading || title, 120);
  const products = jsonLdProducts(blocks, source);
  if (!products.length && name) products.push({
    name, description: clean(meta('og:description','description','twitter:description')),
    price: priceOf(meta('product:price:amount','og:price:amount','price')),
    currency: meta('product:price:currency','og:price:currency','pricecurrency'),
    images: [],
  });
  return products.slice(0,10).map(p => ({
    ...p, brand: p.brand || clean(meta('og:site_name'),60),
    images: p.images.length ? p.images : photo ? [photo] : [],
    url: p.url ?? resolve(source,source) ?? '',
    accent: /^#[0-9a-f]{6}$/i.test(meta('theme-color')) ? meta('theme-color') : undefined,
  }));
}
