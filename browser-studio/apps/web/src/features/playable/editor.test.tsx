// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { parse } from '../../kit/router.ts';
import { openDraft } from './project.ts';
import Playable from './index.tsx';

afterEach(()=>{ cleanup(); vi.unstubAllGlobals(); });
function open(route: string) {
  const {path,query} = parse(route);
  expect(path[0]).toBe('playable');
  return render(<Playable path={path.slice(1)} query={query}/>);
}
const button = (name: string) => screen.getByRole('button',{name});
const edit = (name: string,value:string) => fireEvent.change(screen.getByLabelText(name),{target:{value}});

it('opens all three routes and keeps untrusted data in an isolated, network-free preview',async()=>{
  const network = vi.fn();
  vi.stubGlobal('fetch',network);
  for (const [path,heading] of [['playable','Playable ads'],['supercomputer/marketplace/apps','Apps'],['supercomputer/marketplace/games','Games']] as const) {
    const view = open(path);
    expect(await screen.findByRole('heading',{name:heading})).toBeDefined();
    edit('Title','</script><img src=x>');
    const preview = screen.getByTitle('Interactive preview');
    expect(preview.getAttribute('sandbox')).toBe('allow-scripts');
    expect(preview.getAttribute('srcdoc')).toContain("default-src 'none'");
    expect(preview.getAttribute('srcdoc')).not.toContain('</script><img');
    view.unmount();
  }
  expect(network).not.toHaveBeenCalled();
});

it('restores a saved design, edits and redos, with disabled exports for invalid destinations',async()=>{
  open('playable');
  await screen.findByLabelText('Title');
  expect((button('Download page') as HTMLButtonElement).disabled).toBe(true);
  edit('Title','Tide');
  edit('Destination','https://shop.example.org/tide');
  expect((button('Download page') as HTMLButtonElement).disabled).toBe(false);
  expect(screen.getByTitle('Interactive preview').getAttribute('srcdoc')).not.toContain('shop.example.org');
  fireEvent.click(button('Undo'));
  expect((button('Download page') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button('Redo'));
  fireEvent.click(button('Save version'));
  await screen.findByRole('tab',{name:'My versions (1)'});
  edit('Title','Nightfall');
  fireEvent.click(screen.getByRole('tab',{name:'My versions (1)'}));
  fireEvent.click(button('Open'));
  expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Tide');
  await waitFor(async()=>expect((await openDraft('ads')).title).toBe('Tide'));
});
