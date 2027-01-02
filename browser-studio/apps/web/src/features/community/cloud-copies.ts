import type { Creation, MediaKind, Project } from '@openhiggsfield/contracts';
import { addCreation, asset, exportBundle, exportEditBundle, readBundle, readEditBundle, type Edit } from '@openhiggsfield/studio-core';
import { inspectSharedMedia } from '../../kit/duration.ts';
import { checkMedia, LIMIT, save } from '../../kit/media.ts';
import { to } from '../../kit/router.ts';
import type { CanvasDocument } from '../../kit/pack-canvas.ts';

export const kinds = {
  image: 'Image', video: 'Video', audio: 'Audio', film: 'Cinema project', edit: 'Editing Room timeline',
  canvas: 'Canvas', archive: 'Editing Room archive'
};
export interface Copy {
  kind: keyof typeof kinds;
  title: string;
  details: string;
}
export interface Upload extends Copy {
  file: () => Promise<Blob>;
}
export interface DeviceCopy extends Upload {
  id: string;
  version: number;
  href: string;
}
export type DeviceLink = Pick<DeviceCopy, 'id' | 'version'>;

// Reuse the same allowlist in both directions. Never transfer provider job
// handles, errors, local references to other creations or unfinished results.
function annotations(item: Partial<Creation>) {
  const text = (value?: string) => typeof value === 'string' ? value : undefined;
  return {
    prompt: text(item.prompt) ?? '', modelName: text(item.modelName) ?? 'Cloud file',
    provider: text(item.provider) ?? '', model: text(item.model) ?? '', from: text(item.from) ?? 'upload',
    title: text(item.title), collection: text(item.collection), description: text(item.description),
    ...((item.ai === 'generated' || item.ai === 'edited' || item.ai === 'none') && { ai: item.ai }),
    favourite: item.favourite === true, aspect: text(item.aspect), resolution: text(item.resolution),
    duration: text(item.duration), voice: text(item.voice), seed: Number.isFinite(item.seed) ? item.seed : undefined,
    createdAt: Number.isSafeInteger(item.createdAt) ? item.createdAt : Date.now()
  };
}

function validateMedia(file: Blob, kind: MediaKind) {
  if (checkMedia(file, 'This file') !== kind ||
    !/^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime)|audio\/[a-z0-9.+-]+)(;[^\r\n]*)?$/i.test(file.type))
    throw Error('This file type cannot be synced. Export a standard picture, clip or sound first.');
}

const title = (name: string) => name.trim().slice(0, 140) || 'Untitled';

// Native Editing Room projects live in the editor's own workspace. Transfer
// its full exported archive and leave the actual import to Editing Room.
async function checkArchive(file: Blob) {
  if (file.size > LIMIT) throw Error('Choose an archive up to 100 MB including source media.');
  const { unzipSync } = await import('fflate');
  const entries = new Set<string>();
  try {
    unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter(entry) { entries.add(entry.name); return false; }
    });
  } catch { entries.clear(); }
  if (!entries.has('manifest.json') || !entries.has('project.json'))
    throw Error('Choose a complete archive exported from Editing Room.');
}
export function archiveCopy(file: File): Upload {
  return {
    kind: 'archive', title: title(file.name.replace(/\.studio\.zip$/i, '')), details: '{}',
    async file() {
      await checkArchive(file);
      return file.slice(0, file.size, 'application/zip');
    }
  };
}

export function deviceCopies(media: Creation[], films: Project[], edits: Edit[], canvases: CanvasDocument[]): DeviceCopy[] {
  const files = media.filter(item => item.status === 'done' && item.assetId);
  return [
    ...files.map((item): DeviceCopy => ({
      kind: item.kind, title: title(item.title || item.prompt || item.modelName), details: JSON.stringify(annotations(item)),
      id: item.id, version: item.createdAt, href: to('assets', { open: item.id }),
      async file() {
        const blob = await asset(item.assetId);
        if (!blob) throw Error('The original is missing. Restore it in Library first.');
        validateMedia(blob, item.kind);
        return blob;
      }
    })),
    ...films.map((film): DeviceCopy => ({
      kind: 'film', title: title(film.title), details: '{}', id: film.id, version: film.updatedAt,
      href: to('cinema/' + encodeURIComponent(film.id)),
      async file() {
        const { file, missing } = await exportBundle(film);
        if (missing) throw Error('This film has missing media. Replace the missing files first.');
        return file;
      }
    })),
    // Native room summaries don't contain a playable timeline. Their files
    // are transferred through archiveCopy, never through the legacy exporter.
    ...edits.filter(edit => !edit.room).map((edit): DeviceCopy => ({
      kind: 'edit', title: title(edit.name), details: '{}', id: edit.id, version: edit.updatedAt,
      href: to('editor/' + encodeURIComponent(edit.id)), file: () => exportEditBundle(edit)
    })),
    ...canvases.map((flow): DeviceCopy => ({
      kind: 'canvas', title: title(flow.name), details: '{}', id: flow.id, version: flow.updatedAt,
      href: to('canvas/' + encodeURIComponent(flow.id)),
      async file() {
        const { packCanvas } = await import('../../kit/pack-canvas.ts');
        return packCanvas(flow, flow.view ?? { x: 0, y: 0, k: 1 });
      }
    }))
  ].sort((a, b) => b.version - a.version);
}

// Each studio importer remaps references to fresh browser IDs. A download
// always creates a new copy, including when a project has changed locally.
export async function restoreCopy(copy: Copy, file: Blob, signal: AbortSignal): Promise<DeviceLink | undefined> {
  if (copy.kind === 'archive') {
    await checkArchive(file);
    signal.throwIfAborted();
    save(file, (copy.title.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'timeline') + '.studio.zip');
    return;
  }
  const saved = (item: { id: string; updatedAt: number }) => ({ id: item.id, version: item.updatedAt });
  if (copy.kind === 'film') {
    const film = await readBundle(await file.text(), inspectSharedMedia);
    signal.throwIfAborted();
    return saved(await film.importCopy());
  }
  if (copy.kind === 'edit') {
    const edit = await readEditBundle(file, inspectSharedMedia);
    signal.throwIfAborted();
    return saved(await edit.importCopy());
  }
  if (copy.kind === 'canvas') {
    const { importCanvas } = await import('../../kit/pack-canvas.ts');
    signal.throwIfAborted();
    return saved(await importCanvas(file));
  }
  validateMedia(file, copy.kind);
  const fields = JSON.parse(copy.details);
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw Error('The file details are incomplete. Save another copy.');
  await inspectSharedMedia(file);
  signal.throwIfAborted();
  const item = await addCreation(file, { kind: copy.kind, ...annotations(fields) });
  return { id: item.id, version: item.createdAt };
}
