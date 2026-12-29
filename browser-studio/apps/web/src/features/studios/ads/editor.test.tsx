// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import AdStudio from './index.tsx';
import {loadAds} from './document.ts';
import {parse} from '../../../kit/router.ts';

afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const input=(label:string)=>screen.getByLabelText(label) as HTMLInputElement;
const change=(label:string,value:string)=>fireEvent.change(input(label),{target:{value}});
const click=(name:string)=>fireEvent.click(screen.getByRole('button',{name}));
it('edits a saved product, preserves corrections on subsequent reads, undoes, locks and restores it',async()=>{
  vi.stubGlobal('fetch',vi.fn(()=>{throw Error('No connection expected');}));
  render(<AdStudio section="link"/>);
  await screen.findByText('New draft');
  async function readPage() {
    const file=new File(['<title>Lake</title><meta property="product:price:amount" content="25">'],'saved.html',{type:'text/html'});
    fireEvent.change(input('Read saved page'),{target:{files:[file]}});
    await screen.findByText('Use details');
    click('Use details');
  }
  await readPage();
  expect(input('Product name').value).toBe('Lake');
  change('Product name','Lakeside');
  change('Price on the ad','USD 22');
  change('Opening lines','Meet {product}');
  await readPage();
  expect(input('Product name').value).toBe('Lakeside');
  expect(input('Price on the ad').value).toBe('USD 22');
  change('Price on the ad','USD 23');
  click('Undo');
  expect(input('Price on the ad').value).toBe('USD 22');
  click('Redo');
  expect(input('Price on the ad').value).toBe('USD 23');
  click('9:16');
  fireEvent.click(screen.getByRole('switch',{name:'Lock product'}));
  expect(screen.queryByText('Read link')).toBeNull();
  expect(input('Product name').matches(':disabled')).toBe(true);
  await screen.findByText('Saved in this browser');
  const stored = (await loadAds()).current!.draft;
  expect(stored.ratios).toEqual(['4:5','9:16']);
  expect(stored.locked).toBe(true);
  expect(stored.format).toBe('video');
  cleanup();
  render(<AdStudio section="brand"/>);
  await waitFor(()=>expect(input('Price on the ad').value).toBe('USD 23'));
  change('Brand name','Rain');
  click('Save kit');
  click('New kit');
  click('Rain');
  expect(input('Brand name').value).toBe('Rain');
  expect(input('Opening lines').value).toBe('Meet {product}');
  await screen.findByText('Saved in this browser');
  expect(fetch).not.toHaveBeenCalled();
});
it('opens a working editor from advertised addresses and preserves the planned marketing path',()=>{
  expect(parse('ad-multiplier').full).toBe('studios/marketing/variants');
  expect(parse('marketing-studio').full).toBe('studios/marketing');
  expect(parse('marketing-automation').full).toBe('studios/marketing/brand');
  expect(parse('url-to-video').full).toMatch(/^studios\/(marketing\/link|ads\/url)$/);
});
