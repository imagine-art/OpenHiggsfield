import type { Creation } from '@openhiggsfield/contracts';
import { providerById } from '@openhiggsfield/providers';
import {
  asset, changeClip, creations, edits, isBusy, isRunning, lengthOf, live, newId, sources, stop, studioTool,
  type Edit, type ToolArgs,
} from '@openhiggsfield/studio-core';
import { deleteMemory, listMemories, saveMemory } from './agent-memory.ts';
import { connectedModels, estimateMedia, makeMedia } from './assistant.ts';
import { checkMedia } from './media.ts';
import { go } from './router.ts';
import { isOn, pickUp } from './studio.ts';
import { changeLayer } from '@openhiggsfield/studio-core';

export const opened = live<string | undefined>(undefined);
type Inputs = ToolArgs & { text?: string; clipId?: string; start?: number };
const fail = (text: string) => ({ text, isError: true });
function answer(value: unknown) {
  const keys = Object.values(sources.get()).map(s => s.key).filter(Boolean);
  const text = JSON.stringify(value, (_, v: unknown) =>
    typeof v === 'string' && keys.some(k => v.includes(k)) ? '[redacted]' : v);
  return { text, isError: false };
}
function page<T>(items: T[], offset = 0) {
  return { items: items.slice(offset, offset + 50), ...(offset + 50 < items.length ? { nextOffset: offset + 50 } : {}) };
}
function timeline(edit: Edit) {
  return { id: edit.id, name: edit.name, aspect: edit.aspect, seconds: lengthOf(edit), updatedAt: edit.updatedAt,
    clipCount: edit.room?.clips ?? edit.clips.length + edit.sounds.length + (edit.layers?.length ?? 0), summaryOnly: !!edit.room };
}
export function canResume(c: Creation) {
  const provider = providerById(c.provider);
  return Boolean(provider && c.status !== 'done' && !isBusy(c.id) &&
    (c.note === 'resume' || c.handle && provider.resume && (c.status !== 'failed' || c.error?.startsWith('Stopped'))));
}

async function resultChunk(c: Creation, offset: number) {
  const file = c.status === 'done' && await asset(c.assetId);
  if (!file || !file.size) return fail('No finished file. Check the job in Library.');
  if (offset < 0 || offset >= file.size) return fail('Use the next offset from the previous reply.');
  // Leave room under the helper reply limit for JSON and base64 expansion.
  const chunk = file.slice(offset, offset + 192 * 1024);
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(',')[1]!);
    reader.readAsDataURL(chunk);
  });
  const nextOffset = offset + chunk.size;
  return { isError: false, text: JSON.stringify({
    jobId: c.id, offset, size: file.size, mimeType: file.type, data,
    ...(nextOffset < file.size ? { nextOffset } : {}),
  }) };
}

const safeReasons = new Set([
  'That picture is missing.', 'No connected model can do that. Check Sources.', 'Declined. No generation started.',
  'Choose a source that can use its key in the browser.', 'Could not start. Check Sources and your approval.',
  'The price changed. Review this step again.', 'Could not read the model settings. Check Sources.',
]);
const mediaError = (e: unknown) => e instanceof Error && safeReasons.has(e.message)
  ? e.message : 'Check the model, its inputs and your connection in Sources.';

export async function execute(name: string, args: Inputs, signal: AbortSignal, expires: number) {
  const expired = () => signal.aborted || Date.now() >= expires;
  const actions = { models: connectedModels, make: start, open: show };
  if (expired()) return fail('The request expired.');
  try {
    switch (name) {
      case 'estimate_cost': {
        try {
          const quote = await estimateMedia(args.kind === 'video' ? 'video' : 'image', args);
          return answer({ ...quote, quantity: 1, basis: quote.local ? 'local' : quote.estimateUsd === null ? 'unknown' : 'user rate' });
        } catch (e) { return fail(mediaError(e)); }
      }
      case 'check_job': case 'resume_job': case 'stop_job': case 'get_result': {
        const c = creations.find(args.jobId ?? '');
        if (!c) return fail('Job not found. Check the library in the connected tab.');
        if (name === 'get_result') return await resultChunk(c, args.offset ?? 0);
        if (name === 'check_job') {
          const status = await studioTool(name, args, actions);
          return status.isError ? status : answer({ ...JSON.parse(status.text), canResume: canResume(c),
            canStop: isRunning(c.id), hasResult: c.status === 'done' && Boolean(c.assetId) });
        }
        if (name === 'stop_job') {
          if (!isRunning(c.id)) return fail('This tab is not following that job.');
          stop(c.id);
          return answer({ jobId: c.id, stoppedWaiting: true, providerMayContinue: true });
        }
        if (isBusy(c.id)) return answer({ jobId: c.id, alreadyRunning: true });
        if (!canResume(c)) return fail('No interrupted job to collect. Check the library before starting again.');
        if (!isOn(c.provider) || !pickUp(c)) return fail('Reconnect the original provider in Sources.');
        return answer({ jobId: c.id, resumed: true });
      }
      case 'list_memories': return answer(page(await listMemories(), args.offset));
      case 'save_memory': case 'delete_memory': {
        const rows = await listMemories();
        const previous = rows.find(row => row.id === args.id);
        if (args.id && !previous) return fail('That preference is missing. Refresh the list.');
        const remove = name === 'delete_memory';
        if (!remove && !args.id && rows.length >= 20) return fail('Remove a preference before adding another.');
        const message = remove ? 'Forget this shared preference?\n' + previous?.text :
          previous ? 'Replace this shared preference?\n' + previous.text + '\n\nNew preference\n' + args.text :
            'Remember this preference in the studio assistant?\n' + args.text;
        if (expired() || !window.confirm(message) || expired()) return fail('No preference changed.');
        const guard = { current: previous?.text, expired };
        if (!remove) return answer(await saveMemory(args.text!, args.id, guard));
        await deleteMemory(args.id!, guard);
        return answer({ deleted: args.id });
      }
      case 'list_timelines': return answer(page(edits.items.get().map(timeline), args.offset));
      case 'read_timeline': case 'trim_clip': {
        const edit = edits.find(args.id ?? '');
        if (!edit) return fail('Choose a saved edit from list_timelines.');
        if (edit.room) {
          if (name === 'read_timeline') return answer(timeline(edit));
          return fail('Use open with this timeline ID to trim the multitrack edit in Editing Room.');
        }
        const clips = [...edit.clips, ...edit.sounds, ...edit.layers ?? []];
        if (name === 'read_timeline') return answer({ ...timeline(edit), clips: page(clips.map(c => ({
          id: c.id, name: c.name, kind: c.kind, start: c.start, sourceStart: c.from, length: c.length, full: c.full,
        })), args.offset) });
        const clip = clips.find(c => c.id === args.clipId);
        if (!clip) return fail('Choose a clip in this edit.');
        if (clip.kind === 'image' ? args.start !== 0 : args.start! + args.durationSec! > clip.full) {
          return fail('Keep the trim inside the source. Pictures start at zero.');
        }
        const trim = { from: args.start, length: args.durationSec };
        const copy = { ...changeLayer(changeClip(edit, clip.id, trim), clip.id, trim),
          id: newId('edit'), name: edit.name + ' · Trim' };
        await edits.save(copy);
        return answer(timeline(copy));
      }
      case 'open_layers': case 'open_3d': {
        const entry = creations.find(args.id ?? '');
        const file = entry?.status === 'done' && entry.kind === 'image' && await asset(entry.assetId);
        if (!file) return fail('Choose a finished picture from the library.');
        try { if (checkMedia(file, 'Picture') !== 'image') return fail('Choose a picture.'); }
        catch { return fail('Choose a picture under 100 MB in PNG or JPEG format.'); }
        if (expired()) return fail('The request expired.');
        const path = name === 'open_layers' ? 'layers' : 'image-to-3d';
        go(path, { use: args.id });
        return answer({ opened: path, image: args.id });
      }
      case 'open_music': go('audio/music'); return answer({ opened: 'audio/music' });
      case 'open':
        if (args.id && edits.find(args.id)) {
          go('editor/' + encodeURIComponent(args.id));
          return answer({ opened: args.id });
        }
        break;
    }
    return await studioTool(name, args, actions);
  } catch { return fail('The studio could not complete this request. Check the connected tab and browser storage.'); }

  function start(kind: 'image' | 'video', a: ToolArgs) {
    return makeMedia('MCP', kind, a, signal, expires).then(({ jobId }) => ({ jobId }), e => ({ error: mediaError(e) }));
  }
  function show(kind: 'project' | 'creation', id: string) {
    opened.set(kind === 'creation' ? id : undefined);
    go(kind === 'project' ? 'cinema/' + encodeURIComponent(id) : 'library');
  }
}
