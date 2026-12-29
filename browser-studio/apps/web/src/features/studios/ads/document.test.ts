import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { applyProduct, fresh, variants, words, replaceProduct, validate, editVersion, saveDraft, loadAds, saveResult, removeResult, publicationFile } from './document.ts';
import { AD_SIZE } from './fuobe/layout.ts';
import { layoutCard } from './composite.ts';
import { productsFromPage } from './fuobe/product.ts';

const photo = {name:'sample.jpg',blob:new Blob(['picture'],{type:'image/jpeg'})};
const page = productsFromPage('<title>Sun</title><meta property="product:price:amount" content="19.40">','https://store.example.org/sun')[0]!;
it('keeps corrections for a repeated page, script edits and locked product references',()=>{
  const first = applyProduct(fresh(),page,photo);
  const product = {...first.product, price:'EUR 16', name:'Clay', corrections:{price:true,name:true}};
  const saved = replaceProduct(first,product);
  const again = applyProduct(saved,page);
  expect(again.product).toEqual(product);
  const locked = {...again,locked:true};
  expect(applyProduct(locked,{...page,name:'Other'})).toBe(locked);
  expect(replaceProduct(locked,first.product)).toBe(locked);
  expect(applyProduct(saved,{...page,url:'https://store.example.org/new'}).product.price).toBe('19.4');
});

it('multiplies selected products, portraits, languages, distinct lines and ratios without changing copy',()=>{
  const d = applyProduct(fresh(),page,photo);
  d.ratios=['4:5','1:1'];
  d.copies[0]!.hooks = 'New {product}\nTry it\nTry it';
  d.copies.push({language:'Spanish',hooks:'Prueba {product}',details:'{presenter}',offer:'Oferta {price}',action:'Ver'});
  d.products = [{...d.product,name:'Rain'}];
  d.selected=[0];
  d.presenters=[{...photo,name:'Ada.png'},photo];
  expect(validate(d)).toBe('');
  expect(variants(d)).toHaveLength(24);
  const spanish = variants(d).find(v=>v.copy.language==='Spanish' && v.product.name==='Rain')!;
  expect(words(spanish)).toMatchObject({hook:'Prueba Rain',offer:'Oferta 19.4',details:'Ada'});
  expect(variants(editVersion(spanish,d))).toEqual([spanish]);
  expect(variants({...d,locked:true})).toHaveLength(12);
  expect(validate({...d,withSolo:true})).toMatch(/24/);
});
it('preserves the hook, name, price and call to action across picture and end-card shapes',()=>{
  const d = applyProduct(fresh(),page,photo);
  d.ratios=['9:16','4:5','16:9','1:1'];
  d.kit.name='Rain';
  const measure = (text:string,font:string) => text.length * Number(font.match(/(\d+)px/)![1])*0.5;
  for (const v of variants(d)) for (const closing of [false,true]) for (const layout of ['frame','overlay'] as const) {
    const plan = layoutCard({...v,layout},closing,{w:700,h:400},null,measure);
    expect(plan.body?.lines.join(' ')).toContain('19.4');
    expect(plan.headline.lines.join(' ')).toContain('Sun');
    expect(plan).toMatchObject(AD_SIZE[v.ratio]);
    expect(plan.cta?.text.lines.join(' ')).toBe('See the collection');
  }
});
it('reopens media, rejects stale edits and requires approval of each saved file',async()=>{
  const draft = applyProduct(fresh(),page,photo);
  await saveDraft(draft,0);
  await expect(saveDraft(fresh(),0)).rejects.toThrow(/Another tab/);
  await saveResult({id:'test',date:1,draft,media:new Blob(['paint']),approved:false});
  const {current,history} = await loadAds();
  expect(await current?.draft.product.photo?.blob.text()).toBe('picture');
  expect(()=>publicationFile(history[0]!)).toThrow(/Approve/);
  await saveResult({...history[0]!,approved:true});
  expect(await publicationFile((await loadAds()).history[0]!).text()).toBe('paint');
  await removeResult('test');
  expect((await loadAds()).history).toHaveLength(0);
});
