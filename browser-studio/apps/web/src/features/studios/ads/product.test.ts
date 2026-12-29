import { expect, it } from 'vitest';
import { productsFromPage } from './fuobe/product.ts';

it('reads product lists, brands, prices and relative photos without running the page',()=>{
  const data = {'@graph':[{'@type':'Product',name:'Kiln',description:'<b>One</b> cup',brand:{name:'Clay Room'},
    offers:[{price:'15.00',priceCurrency:'EUR'}], image:[{url:'/kiln.png'},'javascript:alert(1)']},
    {'@type':'ProductGroup',name:'Glaze',offers:{lowPrice:0}}]};
  const html='<script type="application/ld+json">{broken</script><script type="application/ld+json">'+JSON.stringify(data)+'</script>';
  const drafts = productsFromPage(html,'https://shop.example.org/products');
  expect(drafts).toHaveLength(2);
  expect(drafts[0]).toMatchObject({name:'Kiln',brand:'Clay Room',description:'One cup',price:15,currency:'EUR',images:['https://shop.example.org/kiln.png']});
  expect(drafts[1]?.price).toBe(0);
});
it('falls back to visible metadata and decodes escaped copy while ignoring empty pages',()=>{
  const html='<title>Daily</title><meta property="og:title" content="Sun &amp; Rain"><meta name="theme-color" content="#dd2288"><meta property="og:image" content="/kit.jpg"><meta property="product:price:amount" content="12,99">';
  expect(productsFromPage(html)[0]).toMatchObject({name:'Sun & Rain',price:12.99,images:[],accent:'#dd2288',url:''});
  expect(productsFromPage('<h1>River vase</h1>')[0]?.name).toBe('River vase');
  expect(productsFromPage('<script>alert(1)</script>')).toEqual([]);
  expect(()=>productsFromPage(' '.repeat(2000001))).toThrow();
});
