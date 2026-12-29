// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ProductImport from './import.tsx';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const link = 'https://shop.example/collection';
const html = '<img src="https://images.example/pixel"><script type="application/ld+json">' + JSON.stringify([
  {'@type':'Product',name:'Mica',image:'/photo.png',description:'<b>Blue</b> cup'},
  {'@type':'Product',name:'Reed',offers:{price:0,priceCurrency:'EUR'}},
]) + '</script>';
function page() {
  const onApply = vi.fn();
  render(<ProductImport onApply={onApply}/>);
  return onApply;
}
function loadLink(input = link) {
  fireEvent.change(screen.getByLabelText('Product link'), {target:{value:input}});
  fireEvent.click(screen.getByText('Read link'));
}
function loadFile(text:string) {
  fireEvent.change(screen.getByLabelText('Read saved page'),{target:{files:[new File([text],'daily.html',{type:'text/html'})]}});
}

it('reads a saved page without any network, preserves its source and applies only the chosen candidate', async () => {
  const request = vi.fn(); vi.stubGlobal('fetch',request);
  const apply = page();
  loadFile(html);
  await screen.findByText('Mica');
  expect(screen.queryByRole('img')).toBeNull();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Choose a product'),{target:{value:'1'}});
  expect(screen.getByText('EUR 0')).toBeTruthy();
  fireEvent.click(screen.getByText('Use details'));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({name:'Reed',sourceFile:'daily.html',url:'',price:0}),undefined);
  expect(screen.queryByText('Use details')).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it('routes only through the local helper and downloads a photo only on request', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json({url:link,html}))
    .mockResolvedValueOnce(new Response('image',{headers:{'content-type':'image/png'}}));
  vi.stubGlobal('fetch',request);
  vi.stubGlobal('createImageBitmap',vi.fn(async () => ({close:vi.fn()})));
  const revoke = vi.fn();
  class TestURL extends URL {
    static override createObjectURL() { return 'blob:test'; }
    static override revokeObjectURL = revoke;
  }
  vi.stubGlobal('URL',TestURL);
  const apply = page();
  loadLink(link+'#private');
  await screen.findByText('Blue cup');
  expect(request).toHaveBeenCalledOnce();
  expect(JSON.parse(request.mock.calls[0]![1].body)).toEqual({url:link});
  fireEvent.click(screen.getByText('Load photo'));
  expect((await screen.findByRole('img')).getAttribute('src')).toBe('blob:test');
  expect(request).toHaveBeenCalledTimes(2);
  expect(JSON.parse(request.mock.calls[1]![1].body)).toEqual({url:'https://shop.example/photo.png',picture:true});
  for (const [url, init] of request.mock.calls) {
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/product$/);
    expect(init).toMatchObject({redirect:'error',credentials:'omit',method:'POST'});
    expect(init.headers).toEqual({'content-type':'application/json'});
  }
  fireEvent.click(screen.getByText('Use details'));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({name:'Mica'}),expect.objectContaining({name:'Product.png'}));
  expect(revoke).toHaveBeenCalledWith('blob:test');
});

it('rejects oversized files and credentialed links and keeps the ad untouched after cancellation', async () => {
  const request = vi.fn((_:string,init:RequestInit) => new Promise((_,reject) => init.signal?.addEventListener('abort',() => reject(Error('stopped')))));
  vi.stubGlobal('fetch',request);
  const apply = page();
  loadFile('x'.repeat(2_000_001));
  await screen.findByRole('alert');
  expect(screen.getByRole('alert').textContent).toContain('2 MB');
  loadLink('https://user@shop.example/item');
  expect((await screen.findByRole('alert')).textContent).toContain('without a login');
  expect(request).not.toHaveBeenCalled();
  loadLink();
  fireEvent.click(await screen.findByText('Cancel'));
  expect(request.mock.calls[0]![1].signal?.aborted).toBe(true);
  expect(apply).not.toHaveBeenCalled();
  loadFile('<body>No catalog</body>');
  expect((await screen.findByRole('alert')).textContent).toContain('by hand');
});
