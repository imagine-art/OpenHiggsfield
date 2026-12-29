// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {saveSource,sources} from '@openhiggsfield/studio-core';
import {parse} from '../../kit/router.ts';
import Team from './index.tsx';
import {secureLink,type Workspace} from './client.ts';
import {WorkspaceView} from './workspace.tsx';

afterEach(()=>{
  cleanup();
  saveSource('fal',undefined);
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const team:Workspace = {
  service:'team-v1',organization:'Example',account:'https://id.example.org',maxFileSize:5000,directorySync:false,
  who:{id:'reader',email:'reader@example.org',owner:false},canBill:false,billingConfigured:false,
  spaces:[{id:'s',name:'Film',role:'viewer',bytes:3000,used:500,items:[
    {name:'New scene',size:500,id:'c',kind:'film',authorId:'other',creator:'me@example.org',created:1}
  ]}]
};
const actions = {busy:false,run:async(fn:()=>Promise<void>)=>fn()};

it('trust removes only the confirmed connection and never prints a key or submits private notes',()=>{
  const called = vi.fn();
  vi.stubGlobal('fetch',called);
  saveSource('fal',{key:'example-secret',url:'',on:true,remember:true});
  const confirm = vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  expect(parse('trust').full).toBe('team/trust');
  render(<Team path={['trust']} query={new URLSearchParams()}/>);
  const forget=screen.getByRole('button',{name:/^Forget /});
  expect(document.body.textContent).not.toContain('example-secret');
  fireEvent.click(forget);
  expect(sources.get().fal).toBeTruthy();
  fireEvent.click(forget);
  expect(sources.get().fal).toBeUndefined();
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem('openhiggsfield.sources')).not.toContain('example-secret');
  fireEvent.click(screen.getByText('Payment or account'));
  expect(screen.getByRole('link',{name:'Review invoices'}).getAttribute('href')).toBe('#/team/account');
  const field = screen.getByLabelText('Private note');
  fireEvent.change(field,{target:{value:'private draft'}});
  expect((screen.getByText('Download private note') as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(screen.getByText('Clear note'));
  expect((field as HTMLTextAreaElement).value).toBe('');
  expect(called).not.toHaveBeenCalled();
});
it('leaves local billing and team rooms usable when the organization service is absent',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('',{status:404})));
  render(<Team path={['account']} query={new URLSearchParams()}/>);
  expect(await screen.findByRole('link',{name:'Open team rooms'})).toBeTruthy();
  expect(screen.getByText('Manage limits').getAttribute('href')).toBe('#/gpu');
  expect(screen.queryByText('Manage billing in Stripe')).toBeNull();
  expect(secureLink('javascript:alert(1)')).toBeUndefined();
  expect(secureLink('https://user@billing.example.org')).toBeUndefined();
});
it('only exposes owner controls to the owner and scopes grant requests to the selected space',async()=>{
  const {rerender}=render(<WorkspaceView {...actions} team={team}/>);
  expect(screen.getByRole('button',{name:'Open a copy'})).toBeTruthy();
  expect(screen.queryByText('Remove')).toBeNull();
  expect(screen.queryByText('Create workspace')).toBeNull();
  const call=vi.fn().mockResolvedValue(new Response('{}',{headers:{'content-type':'application/json'}}));
  vi.stubGlobal('fetch',call);
  const owner = {...team,who:{id:'admin',email:'admin@example.org',owner:true},
    directory:[{id:'reader',name:'reader@example.org',active:1,kind:'User' as const}]};
  rerender(<WorkspaceView {...actions} team={owner}/>);
  const role = screen.getByLabelText('Role for reader@example.org');
  fireEvent.change(role,{target:{value:'editor'}});
  await waitFor(()=>expect(call).toHaveBeenCalledOnce());
  expect(call.mock.calls[0]?.[0]).toBe('/team-api/grant');
  expect(JSON.parse(call.mock.calls[0]?.[1]?.body)).toEqual({space:'s',target:'reader',role:'editor'});
});
