// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { projects, sources, type AgentJob, type Talk } from '@openhiggsfield/studio-core';
import { providerById } from '@openhiggsfield/providers';
import { runAgent } from '../../kit/agent.ts';
import { listMemories, deleteMemory, saveMemory } from '../../kit/agent-memory.ts';
import { Approval } from '../../kit/approval.tsx';
import { modelKey, setRate } from '../../kit/usage.ts';
import { parse } from '../../kit/router.ts';
import { fillSkill, Skills } from './skills.tsx';

const job = (): AgentJob => ({ id:'agent_test', text:'Plan this', thread:'movie', startAt:1, createdAt:1, items:[], messages:[], status:'running' });
const local = {on:true,key:'',remember:false,url:''};
const run = (j: AgentJob, save: (t:Talk) => Promise<void> = async () => {}) => runAgent(j, [], save, new AbortController().signal);
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  sources.set({'chat-server': local});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('includes attached text and image references and reads opted-in shared memory fresh on every turn', async () => {
  const saved = await saveMemory('Use indigo ink.');
  await saveMemory('Use blue paint.', saved.id);
  const chat = vi.spyOn(providerById('chat-server')!, 'chat').mockResolvedValue({role:'assistant',content:'A supplied reply'});
  const j = job();
  j.settings = {memory:true,attachments:[{name:'file.txt',text:'A night crossing'},{name:'photo.jpg',image:'made_ref'}]};
  await run(j);
  expect(chat.mock.calls[0]![0][0]?.content).toContain('Use blue paint.');
  expect(chat.mock.calls[0]![0][1]?.content).toContain('A night crossing');
  expect(chat.mock.calls[0]![0][1]?.content).toContain('made_ref');
  await deleteMemory(saved.id);
  expect(await listMemories()).toEqual([]);
  await run(j);
  expect(chat.mock.calls[1]![0][0]?.content).not.toContain('Use blue paint.');
  await expect(saveMemory('Stale edit',saved.id)).rejects.toThrow(/removed/);
});

it('prevents unpriced and over-limit hosted replies before submission, retaining prior reservations', async () => {
  sources.set({openrouter:{...local,chat:'my-model'}});
  const chat = vi.spyOn(providerById('openrouter')!, 'chat').mockResolvedValue({role:'assistant',content:'OK'});
  const j = {...job(), settings:{capUsd:1}, reservedUsd:0.8};
  await expect(run(j)).rejects.toThrow(/price/);
  setRate(modelKey('openrouter','my-model'),'0.21');
  await expect(run(j)).rejects.toThrow(/left/);
  expect(chat).not.toHaveBeenCalled();
  setRate(modelKey('openrouter','my-model'),'0.2');
  await run(j, async turn => { expect(turn.reservedUsd).toBe(1); });
  expect(chat).toHaveBeenCalledOnce();
});

it('resumes the unpaid second step only and holds local writes until plan approval', async () => {
  const j = job();
  j.messages = [{role:'user',content:'Set up my film'}, {role:'assistant',content:'',tool_calls:[
    {id:'existing',type:'function',function:{name:'make_image',arguments:'{}'}},
    {id:'remaining',type:'function',function:{name:'make_storyboard',arguments:'{"title":"Night train","scene":"Trees flash past. A dog sleeps."}'}},
  ]}, {role:'tool',tool_call_id:'existing',content:'Picture ready'}];
  vi.spyOn(providerById('chat-server')!, 'chat').mockResolvedValue({role:'assistant',content:'Done'});
  render(<Approval/>);
  const states:Talk[] = [];
  let promise!:Promise<void>;
  act(() => { promise = run(j, async turn => { states.push(structuredClone(turn)); }); });
  const approve = await screen.findByText('Allow once');
  expect(projects.items.get()).toHaveLength(0);
  expect(states[0]?.items[0]).toMatchObject({kind:'plan',state:'review',estimateUsd:0});
  fireEvent.click(approve);
  await promise;
  expect(projects.items.get()[0]?.title).toBe('Night train');
  expect(states.at(-1)?.items[1]).toMatchObject({kind:'tool',done:{link:{name:'Night train'}}});
});

it('opens an editable skills recipe and runs its real search with no chat connection', async () => {
  sources.set({});
  expect(parse('supercomputer/marketplace/skills').path).toEqual(['agent','skills']);
  expect(fillSkill('A {{Place}} near {{Place}}', {Place:'bridge'})).toBe('A bridge near bridge');
  expect(() => fillSkill('{{constructor}}',{})).toThrow();
  const choose = vi.fn();
  render(<Skills draft="" useSkill={choose}/>);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Camera ideas'}});
  fireEvent.click(screen.getByText('Use skill'));
  fireEvent.change(screen.getByLabelText('Movement'),{target:{value:'zoom'}});
  fireEvent.click(screen.getByText('Review in Agent'));
  expect(choose).toHaveBeenCalledWith('zoom', {tool:'find_ideas',name:'Camera ideas'});
  const j = job(); j.text = 'zoom'; j.settings = {skill:choose.mock.calls[0]![1]};
  const saved:Talk[] = [];
  await run(j, async t => { saved.push(structuredClone(t)); });
  expect(saved.at(-1)?.messages.at(-1)?.content.toLowerCase()).toContain('zoom');
});
