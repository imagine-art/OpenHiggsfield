// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {chooseLanguage,translatePage,useLanguage} from './kit/language.ts';
import Languages from './features/languages/index.tsx';
import {parse} from './kit/router.ts';
import {Help,guides} from './features/learn/help.tsx';

afterEach(()=>{
  cleanup();
  chooseLanguage('en');
  localStorage.clear();
  vi.unstubAllGlobals();
});
function Editor(){
  useLanguage();
  return <>
    <Languages/>
    <input aria-label="Display name" placeholder="Search lessons" defaultValue="Image"/>
    <button aria-label="Choose a model">Choose a model</button>
    <span translate="no">Projects</span>
  </>;
}

it('switches controls and accessible names both ways, keeping typed text and opting out of downloads',async()=>{
  const request=vi.fn();
  vi.stubGlobal('fetch',request);
  render(<Editor/>);
  fireEvent.click(screen.getByText('Español'));
  expect(await screen.findByText('Idiomas')).toBeTruthy();
  expect(screen.getByRole('button',{name:'Elegir un modelo'})).toBeTruthy();
  fireEvent.click(screen.getByText('العربية'));
  expect(await screen.findByText('اللغات')).toBeTruthy();
  expect(document.documentElement.dir).toBe('rtl');
  const field=screen.getByLabelText('اسم العرض') as HTMLInputElement;
  expect(field.value).toBe('Image');
  expect(field.placeholder).toBe('البحث في الدروس');
  expect(screen.getByText('Projects')).toBeTruthy();
  fireEvent.click(screen.getByText('English'));
  expect(document.documentElement.dir).toBe('ltr');
  expect(field.placeholder).toBe('Search lessons');
  expect(field.getAttribute('aria-label')).toBe('Display name');
  expect(screen.getByRole('button',{name:'Choose a model'})).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});
it('destroys a late language engine when a user has changed away and back',async()=>{
  const destroy=vi.fn();
  let finish!:(translator:unknown)=>void;
  vi.stubGlobal('Translator',{create:()=>new Promise(resolve=>{finish=resolve;})});
  chooseLanguage('es');
  const loading=translatePage();
  chooseLanguage('ar');
  chooseLanguage('es');
  finish({destroy});
  await loading;
  expect(destroy).toHaveBeenCalledOnce();
});
it('handles new accessible labels from a live control after locale changes',async()=>{
  render(<Editor/>);
  act(()=>chooseLanguage('es'));
  const input=screen.getByLabelText('Nombre visible');
  input.setAttribute('aria-label','Save');
  await waitFor(()=>expect(input.getAttribute('aria-label')).toBe('Guardar'));
  act(()=>chooseLanguage('en'));
  expect(input.getAttribute('aria-label')).toBe('Save');
});
it('routes help articles, enterprise support and existing customer aliases without losing query arguments',()=>{
  const article=parse('creator-hub/help-center/credits/how-credits-work?from=image');
  expect(article.path).toEqual(['learn','help','credits','how-credits-work']);
  expect(article.query.get('from')).toBe('image');
  expect(parse('enterprise-help-center/manage-account/members-roles').path).toEqual(['learn','help','manage-account','members-roles']);
  expect(parse('academy').full).toBe('learn');
  expect(parse('team-plan').full).toBe('pricing/team');
  expect(parse('supercomputer').full).toBe('agent');
  expect(parse('constructor').full).toBe('constructor');
});
it('filters real local guidance and preserves articles with working internal destinations',()=>{
  render(<Help category="account" slug="who-owns-my-generations-and-can-i-use-them-commercially"/>);
  expect(screen.getByText('Rights and commercial use').closest('details')?.open).toBe(true);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'prompt camera'}});
  expect(screen.getByText('Write a prompt')).toBeTruthy();
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'unfindable'}});
  fireEvent.click(screen.getByText('Clear search'));
  expect(screen.getByText('Privacy and deletion')).toBeTruthy();
  expect(guides.length).toBeGreaterThanOrEqual(28);
  for(const [,name,advice,href] of guides){
    expect(name).toBeTruthy();
    expect(advice.length).toBeGreaterThan(80);
    expect(href.startsWith('#/')).toBe(true);
  }
});

it('keeps the Agent start link local and opens the organization access guide with honest limits',()=>{
  const start=parse('start/agent?from=team');
  expect(start.path).toEqual(['agent']);
  expect(start.query.get('from')).toBe('team');
  const org=parse('enterprise?from=home');
  expect(org.path).toEqual(['learn','help','manage-account','directory']);
  expect(org.query.get('from')).toBe('home');
  render(<Help category={org.path[2]} slug={org.path[3]}/>);
  const article=screen.getByText('Directory and identity access').closest('details');
  expect(article?.open).toBe(true);
  expect(article?.textContent).toContain('SSO, SAML and SCIM are unavailable');
  expect(article?.querySelector('a')?.getAttribute('href')).toBe('#/team-plan');
  expect(parse('enterprise-help-center/manage-account').full).toBe('learn/help/manage-account');
  expect(parse('start/unknown').full).toBe('start/unknown');
});
