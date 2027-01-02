import type { Moment } from './moments.ts';
import type { Board, Creation, Element, Flow, MediaKind, MediaResult, Project } from '@openhiggsfield/contracts';
import { deleteFlow, editRevision, EditConflictError, erase, eraseEditDraftRow, freeFiles, ProjectConflictError, purgeTrashed, readAll, readEditDraftRows, readOne, updateSelection, write, writeBundle, writeEdit, writeEditDraftRow, writeProject, type EditDraftRecord, type Table } from './database.ts';
import { live, newId, type Live } from './store.ts';
export { EditConflictError, ProjectConflictError } from './database.ts';

/** A saved list that the screen can follow. */
export interface Shelf<T extends { id: string }> { items: Live<T[]>; ready: Live<boolean>; load(): Promise<void>; save(item: T): Promise<void>; remove(id: string): Promise<void>; find(id: string): T | undefined }
const editRevisions = new Map<string, number>();
const editSaveTails = new Map<string, Promise<void>>();
const committedEdits = new Map<string, { id: string }>();
const projectRevisions = new Map<string, number>();
const projectSaveTails = new Map<string, Promise<void>>();
const committedProjects = new Map<string, { id: string }>();
const editDraftRecords = new Map<string, EditDraftRecord>();
export const editDraftUpdates = live(0);

export function getEditDrafts(editId: string): Array<EditDraftRecord & { edit: Edit }> {
  return [...editDraftRecords.values()]
    .filter((record) => record.editId === editId)
    .sort((a, b) => b.savedAt - a.savedAt) as Array<EditDraftRecord & { edit: Edit }>;
}

export async function saveEditDraft(ownerId: string, edit: Edit): Promise<string> {
  const record: EditDraftRecord & { edit: Edit } = {
    id: `${ownerId}:${edit.id}`,
    editId: edit.id,
    ownerId,
    savedAt: Date.now(),
    edit,
  };
  await writeEditDraftRow(record);
  editDraftRecords.set(record.id, record);
  editDraftUpdates.set(value => value + 1);
  return record.id;
}

export async function removeEditDraft(draftId: string): Promise<void> {
  await eraseEditDraftRow(draftId);
  editDraftRecords.delete(draftId);
  editDraftUpdates.set(value => value + 1);
}

async function saveEdit(item: { id: string }) {
  const previous = editSaveTails.get(item.id) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.then(() => gate);
  editSaveTails.set(item.id, tail);
  await previous;
  try {
    const revision = await writeEdit(item, editRevisions.get(item.id));
    editRevisions.set(item.id, revision);
  } finally {
    release();
    if (editSaveTails.get(item.id) === tail) editSaveTails.delete(item.id);
  }
}

async function saveProject(item: { id: string }) {
  const previous = projectSaveTails.get(item.id) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.then(() => gate);
  projectSaveTails.set(item.id, tail);
  await previous;
  try {
    const revision = await writeProject(item, projectRevisions.get(item.id));
    projectRevisions.set(item.id, revision);
  } finally {
    release();
    if (projectSaveTails.get(item.id) === tail) projectSaveTails.delete(item.id);
  }
}

function shelf<T extends { id: string }>(table: Table, order: (a: T, b: T) => number): Shelf<T> {
  const items = live<T[]>([]); const ready = live(false); let loading: Promise<void> | undefined;
  const load = () => (loading ??= Promise.all([
    readAll<T & { _revision?: unknown }>(table),
    table === 'edits' ? readEditDraftRows() : Promise.resolve([]),
  ]).then(([rows, draftRows]) => {
    if (table === 'edits') {
      for (const record of draftRows) editDraftRecords.set(record.id, record);
      editDraftUpdates.set(value => value + 1);
    }
    const visible = table === 'edits' || table === 'projects' ? rows.map(row => {
      (table === 'edits' ? editRevisions : projectRevisions).set(row.id, editRevision(row));
      const item = { ...row };
      delete item._revision;
      (table === 'edits' ? committedEdits : committedProjects).set(row.id, item);
      return item as T;
    }) : rows;
    items.set((now) => [...now, ...visible.filter((r) => !now.some((n) => n.id === r.id))].sort(order));
  }).catch((error) => { trouble.set((error as Error).message); }).finally(() => ready.set(true)));
  return {
    items, ready, load, find: (id) => items.get().find((i) => i.id === id),
    async save(item) {
      items.set((now) => (now.some((i) => i.id === item.id) ? now.map((i) => (i.id === item.id ? item : i)) : [item, ...now]).toSorted(order));
      try {
        if (table === 'edits') await saveEdit(item);
        else if (table === 'projects') await saveProject(item);
        else await write(table, item);
        if (table === 'edits') committedEdits.set(item.id, item);
        else if (table === 'projects') committedProjects.set(item.id, item);
      } catch (error) {
        if ((table === 'edits' || table === 'projects') && items.get().find((saved) => saved.id === item.id) === item) {
          const revisions = table === 'edits' ? editRevisions : projectRevisions;
          const committed = table === 'edits' ? committedEdits : committedProjects;
          try {
            const stored = await readOne<T & { _revision?: unknown }>(table, item.id);
            if (stored) {
              revisions.set(item.id, editRevision(stored));
              const restored = { ...stored };
              delete restored._revision;
              committed.set(item.id, restored);
              items.set((now) => now.map((saved) => saved.id === item.id ? restored as T : saved).toSorted(order));
            } else {
              committed.delete(item.id);
              items.set((now) => now.filter((saved) => saved.id !== item.id));
            }
          } catch (refreshError) {
            trouble.set(`The saved ${table === 'edits' ? 'edit' : 'project'} could not be refreshed: ${(refreshError as Error).message}`);
            const restored = committed.get(item.id);
            items.set((now) => (restored
              ? now.map((saved) => saved.id === item.id ? restored as T : saved)
              : now.filter((saved) => saved.id !== item.id)).toSorted(order));
          }
        }
        if (!(error instanceof EditConflictError) && !(error instanceof ProjectConflictError)) trouble.set((error as Error).message);
        throw error;
      }
    },
    async remove(id) { await erase(table, id); if (table === 'edits') { editRevisions.delete(id); committedEdits.delete(id); } else if (table === 'projects') { projectRevisions.delete(id); committedProjects.delete(id); } items.set((now) => now.filter((i) => i.id !== id)); },
  };
}
/** Set when the browser could not save something. The app shows it to the user. */
export const trouble = live('');
const newest = (a: { createdAt: number }, b: { createdAt: number }) => b.createdAt - a.createdAt; const latest = (a: { updatedAt: number }, b: { updatedAt: number }) => b.updatedAt - a.updatedAt;
export const creations = shelf<Creation>('creations', newest);
export type Trashed = Creation & {deletedAt:number};
export const trash=shelf<Trashed>('trash',(a,b)=>b.deletedAt-a.deletedAt);
export function sourceIds(...assets:(string|undefined)[]) {
  const records=creations.items.get();
  return [...new Set(assets.flatMap(assetId=>{
    if(!assetId)return [];
    const source=records.find(c=>c.assetId===assetId);
    return source?[source.id]:[];
  }))];
}
export async function moveToTrash(ids:string[]) {
  const deletedAt=Date.now();
  const moved=await updateSelection<Creation,Trashed>(ids,'creations','trash',row=>{
    if(row.status!=='done')throw Error('Only finished files can be moved to Trash.');
    return {...row,deletedAt};
  });
  creations.items.set(items=>items.filter(item=>!ids.includes(item.id)));
  trash.items.set(items=>[...moved,...items.filter(item=>!ids.includes(item.id))]);
}
export async function restoreFiles(ids:string[]) {
  const moved=await updateSelection<Trashed,Creation>(ids,'trash','creations',({deletedAt:_removed,...item})=>item);
  trash.items.set(items=>items.filter(item=>!ids.includes(item.id)));
  creations.items.set(items=>[...moved,...items.filter(item=>!ids.includes(item.id))].sort(newest));
}
export async function deleteForever(id:string) {
  const freed=await purgeTrashed<Creation>(id,'trash',item=>item.assetId?[item.assetId]:[]);
  trash.items.set(items=>items.filter(item=>item.id!==id));
  freed.forEach(discardCachedAsset);
}
export function discardCachedAsset(id: string) {
  const url=links.get(id);
  if(url)URL.revokeObjectURL(url);
  links.delete(id);
  known.delete(id);
}
export async function annotateFiles(ids:string[],changes:Pick<Creation,'title'|'description'|'collection'|'favourite'>){
  const saved=await updateSelection<Creation,Creation>(ids,'creations','creations',row=>({
    ...row,
    ...(changes.title!==undefined&&ids.length===1&&{title:changes.title.trim().slice(0,140)}),
    ...(changes.description!==undefined&&ids.length===1&&{description:changes.description.trim().slice(0,2000)}),
    ...(changes.collection!==undefined&&{collection:changes.collection.trim().slice(0,80)}),
    ...(changes.favourite!==undefined&&{favourite:changes.favourite}),
  }));
  const revised=new Map(saved.map(c=>[c.id,c]));
  creations.items.set(items=>items.map(item=>revised.get(item.id)??item));
}
export const elements = shelf<Element>('elements', newest);
export const boards = shelf<Board>('boards', newest);
export const projects = shelf<Project>('projects', latest);
type RemovedFilm = Project & { removedAt: number };
export const projectTrash = shelf<RemovedFilm>('projectTrash', (a, b) => b.removedAt - a.removedAt);
export async function removeFilm(id: string) {
  const [film] = await updateSelection<Project, RemovedFilm>([id], 'projects', 'projectTrash', p => ({ ...p, removedAt: Date.now() }));
  projectRevisions.delete(id);
  committedProjects.delete(id);
  projects.items.set(items => items.filter(item => item.id !== id));
  projectTrash.items.set(items => [film!, ...items.filter(item => item.id !== id)]);
}
export async function restoreFilm(id: string) {
  const [film] = await updateSelection<RemovedFilm & { _revision?: unknown }, Project & { _revision?: unknown }>([id], 'projectTrash', 'projects',
    ({ removedAt: _date, ...project }) => ({ ...project, updatedAt: Date.now() }));
  projectRevisions.set(film!.id, editRevision(film!));
  const clean = { ...film! };
  delete clean._revision;
  committedProjects.set(clean.id, clean);
  projectTrash.items.set(items => items.filter(item => item.id !== id));
  projects.items.set(items => [clean, ...items.filter(item => item.id !== id)]);
}
export const flows = shelf<Flow>('flows', latest);
/** A box keeps its own file and its last result. Most of them are not in Library. */
export const canvasFiles = (flow: Flow) => flow.nodes.flatMap(({ data }) => [data.assetId, data.result].filter(id => !!id) as string[]);
export async function deleteCanvas(id: string) {
  const freed = await deleteFlow<Flow>(id, canvasFiles);
  flows.items.set(items => items.filter(item => item.id !== id));
  freed.forEach(discardCachedAsset);
}
/** Free the files that a rerun or a removed box left behind. Call it when Undo can no longer bring them back. */
export async function releaseCanvasFiles(ids: Iterable<string>) {
  const unused = [...ids].filter(id => !inUse(id));
  if (unused.length) (await freeFiles(unused)).forEach(discardCachedAsset);
}
export type TransitionKind = 'fade' | 'black' | 'left' | 'right' | 'up' | 'down' | 'slide' | 'push' | 'zoom' | 'blur';
export interface Transition { to: string; kind: TransitionKind; length: number }
/** Time relative to the original media, unchanged by trimming or splitting a clip. */
export interface FramingPoint { time: number; x: number; y: number; cut?: boolean; manual?: boolean; lost?: boolean }
export interface Framing { mode: 'fill' | 'fit' | 'blur'; x: number; y: number; zoom: number; track?: FramingPoint[] }
/** Linked audio follows a picture or, with no shotId, the entire picture track. */
export interface SoundLink { shotId?: string; delay: number }
export interface Clip { follow?: SoundLink; framing?: Framing; transition?: Transition; id: string; assetId: string; kind: MediaKind; name: string; /** Seconds. */ start: number; from: number; length: number; full: number; volume: number;
  /** Sounds only. Seconds of fade at each end, and how many dB to go down while voices are heard. */
  fadeIn?: number; fadeOut?: number; lower?: number }
export interface Title { id: string; text: string; start: number; length: number }
export interface Caption { shotId?: string; id: string; text: string; start: number; length: number }
export type CaptionStyle = 'box' | 'outline' | 'yellow';
/** How loud an export should be. Left out, the mix is exported exactly as set on the timeline. */
export type ExportLoudness = 'peak' | -14 | -16 | -23;
export const exportLoudness: readonly ExportLoudness[] = ['peak', -14, -16, -23];
export interface Edit {
  loudness?: ExportLoudness;
  /** Native multitrack projects keep their full scene and media in the browser file system. */
  room?: { id: string; clips: number; duration: number; sourceId?: string };
  moments?: Moment[]; captions?: Caption[]; captionStyle?: CaptionStyle; id: string; name: string; aspect: string; clips: Clip[]; sounds: Clip[]; titles: Title[]; updatedAt: number }
export const edits = shelf<Edit>('edits', latest);

export function registerNewEdit(id: string) {
  editRevisions.set(id, 0);
}

export async function reloadEdit(id: string) {
  const stored = await readOne<Edit & { _revision?: unknown }>('edits', id);
  if (!stored) throw Error('This edit is no longer available in this browser.');
  editRevisions.set(id, editRevision(stored));
  const item = { ...stored };
  delete item._revision;
  const edit = item as Edit;
  committedEdits.set(id, edit);
  edits.items.set(items => items.some(item => item.id === id)
    ? items.map(item => item.id === id ? edit : item).toSorted(latest)
    : [edit, ...items].toSorted(latest));
  return edit;
}

interface Asset { id: string; blob: Blob; name: string; createdAt: number }
const links = new Map<string, string>(); const known = new Map<string, Blob>();
// An unsaved storyboard can reuse the renderer without writing its preview inputs to IndexedDB.
export function previewAsset(blob: Blob) {
  const id = newId('preview');
  known.set(id, blob);
  return { id, release: () => { known.delete(id); } };
}

/** Promote temporary inputs once, retaining existing Library asset IDs and linked clip IDs. */
export async function saveAnimatic(draft: Edit): Promise<Edit> {
  const existing = edits.find(draft.id);
  if (draft.room || existing?.room)
    throw Error('Open the multitrack project in Editing Room. Save the storyboard as a separate timeline.');
  if (existing) return existing;
  const media = new Map<string, Asset>();
  const now = Date.now();
  const bind = (clip: Clip): Clip => {
    if (!clip.assetId.startsWith('preview_')) return clip;
    let saved = media.get(clip.assetId);
    if (!saved) {
      const blob = known.get(clip.assetId);
      if (!blob) throw Error('A preview file is missing. Open the storyboard preview again.');
      saved = { id: newId('asset'), blob, name: clip.name, createdAt: now };
      media.set(clip.assetId, saved);
    }
    return { ...clip, assetId: saved.id };
  };
  const timeline = { ...draft, clips: draft.clips.map(bind), sounds: draft.sounds.map(bind), updatedAt: now };
  await writeBundle('edits', timeline, [...media.values()]);
  registerNewEdit(timeline.id);
  edits.items.set(items => [timeline, ...items]);
  return timeline;
}
export async function keep(blob: Blob, name = ''): Promise<string> {
  const id = newId('asset');
  try { await write('assets', { id, blob, name, createdAt: Date.now() } as Asset); }
  catch (error) { trouble.set((error as Error).message); throw error; }
  known.set(id, blob);
  return id;
}
export async function asset(id: string | undefined): Promise<Blob | undefined> { if (!id) return undefined; const here = known.get(id); if (here) return here; const row = await readOne<Asset>('assets', id).catch(() => undefined); if (row) known.set(id, row.blob); return row?.blob; }
/** A link to a saved file for img, video and audio tags. Made once per file. */
export async function assetLink(id: string | undefined): Promise<string | undefined> { if (!id) return undefined; const here = links.get(id); if (here) return here; const blob = await asset(id); if (!blob) return undefined; const again = links.get(id); if (again) return again; const link = URL.createObjectURL(blob); links.set(id, link); return link; }
export async function forget(id: string | undefined) {
  if (!id) return;
  try { await erase('assets', id); discardCachedAsset(id); }
  catch { trouble.set('The file could not be removed. Check browser storage and try again.'); }
}

/** Keep the accepted job recoverable until all returned files reach storage. */
export async function saveResults(creation: Creation, results: MediaResult[]): Promise<Creation> {
  if (!results.length || results.some(result => !result.blob?.size))
    throw Error('A result was empty. Check the source before trying again.');
  const { handle: _handle, note: _note, error: _error, ...base } = creation;
  const createdAt = Date.now();
  const files: Asset[] = results.map(({blob}) => ({id:newId('asset'), name:'', blob, createdAt}));
  const records = results.map(({kind},index): Creation => ({
    ...base, ...(index ? { id:newId('made'), createdAt } : {}),
    status:'done', kind, assetId:files[index]!.id,
  }));
  try { await writeBundle('creations', records, files); }
  catch (reason) { trouble.set((reason as Error).message); throw reason; }
  for (const file of files) known.set(file.id, file.blob);
  creations.items.set(items => [...records, ...items.filter(item => item.id !== creation.id)].sort(newest));
  return records[0]!;
}

/** Saves something the user made or brought, so it shows up in the library. */
export async function addCreation(blob: Blob, about: Pick<Creation, 'kind' | 'prompt' | 'from' | 'modelName'> & Partial<Creation>): Promise<Creation> {
  const creation: Creation = { id: newId('made'), status: 'done', provider: 'on-device', model: '', createdAt: Date.now(), ...about };
  return saveResults(creation, [{ kind:creation.kind, blob }]);
}
/** Shows an entry as another tab left it, with any further results that tab saved. */
export async function showSaved(id: string) {
  const rows = await readAll<Creation>('creations');
  creations.items.set(now => {
    const news = rows.filter(row => row.id === id || !now.some(item => item.id === row.id));
    return [...now.filter(item => item.id !== id && !news.some(row => row.id === item.id)), ...news].sort(newest);
  });
}
/** The stored entry, or `unread` when storage cannot be read. */
export const savedCreation = (id: string, unread?: Creation) => readOne<Creation>('creations', id).catch(() => unread);
export async function removeCreation(id: string) {
  const item = creations.find(id);
  // A job that failed here may have been finished by another tab since. Show that result instead of deleting it.
  if (item && item.status !== 'done' && (await savedCreation(id))?.status === 'done') return showSaved(id);
  await creations.remove(id);
  if (item?.assetId && !inUse(item.assetId)) await forget(item.assetId);
}
/** True while a project, element, board, edit or canvas still shows the file. */
export function inUse(assetId: string) {
  return [
    [projects, projectTrash, elements, boards, edits, flows, creations, trash]
      .some((s) => JSON.stringify(s.items.get()).includes(assetId)),
    JSON.stringify([...editDraftRecords.values()]).includes(assetId),
  ].some(Boolean);
}
