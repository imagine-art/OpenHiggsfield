import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { enqueue, listJobs, nextRun, retryJob, stopJob, withinCap, workNext, type AgentSettings } from '../src/index.ts';

it('advances the local calendar through clock changes and never doubles a repeated hour', () => {
  const tz = 'America/New_York';
  expect(nextRun({kind:'daily', time:'02:30'}, tz, Date.parse('2026-03-08T05:00Z'))).toEqual(Date.parse('2026-03-08T07:30Z'));
  const rule = {kind:'weekly' as const, days:[0], time:'01:30'};
  expect(nextRun(rule, tz, Date.parse('2026-11-01T04:00Z'))).toEqual(Date.parse('2026-11-01T05:30Z'));
  expect(nextRun(rule, tz, Date.parse('2026-11-01T05:30Z'))).toEqual(Date.parse('2026-11-08T06:30Z'));
});

it('refuses missing and excessive prices under a limit, including zero', async () => {
  expect(withinCap(1, 0.6, 0.4).ok).toBe(true);
  expect(withinCap(1, 0.6, 0.41).ok).toBe(false);
  expect(withinCap(1, 0, null).ok).toBe(false);
  expect(withinCap(0, 0, 0).ok).toBe(true);
  await expect(enqueue('test', 'desk', 0, {capUsd:-1})).rejects.toThrow();
  await expect(enqueue('test', 'desk', 0, {repeat:{rule:{kind:'daily',time:'00:00'},zone:'UTC'}})).rejects.toThrow();
});

it('catches up once, schedules the next fresh chat even if offline, and retries without another recurrence', async () => {
  const hour = 3_600_000;
  const options: AgentSettings = {capUsd:1, repeat:{rule:{kind:'hours', from:0, every:1},zone:'UTC'}, attachments:[{name:'brief',text:'go'}]};
  const first = await enqueue('make a film', 'scene', 0, options);
  const changed = () => {};
  await workNext(4 * hour + 1, async (_, __, save) => {
    const next = (await listJobs()).find(j => j.status === 'waiting')!;
    expect(next.startAt).toBe(5 * hour);
    expect(next.thread).not.toBe(first.thread);
    expect(next.settings).toEqual(options);
    await save({items:[],messages:[{role:'assistant',content:'outline'}],reservedUsd:0.4});
    throw Error('offline');
  }, changed);
  const rows = await listJobs();
  expect(rows).toHaveLength(2);
  await stopJob(rows.find(j => j.status === 'waiting')!.id);
  const retried = await retryJob(first.id);
  expect(retried?.reservedUsd).toBe(0.4);
  expect(retried?.settings?.repeat).toBeUndefined();
  expect(await retryJob(first.id)).toBeUndefined();
  await workNext(Date.now(), async j => { expect(j.messages[0]?.content).toBe('outline'); }, changed);
  expect((await listJobs()).map(j => j.status).sort()).toEqual(['failed','finished']);
});
