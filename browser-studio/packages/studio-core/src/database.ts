/** Everything the user makes stays in this browser, in IndexedDB. */
export const TABLES = ['assets', 'creations', 'elements', 'boards', 'projects', 'flows', 'edits', 'editDrafts', 'agentJobs', 'trash', 'projectTrash'] as const;
export type Table = (typeof TABLES)[number];
let opening: Promise<IDBDatabase> | undefined;
const NAME = 'openhiggsfield';

export function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('This browser blocks storage, so nothing can be saved here.'));
    const request = indexedDB.open(NAME, 5);
    request.onupgradeneeded = () => { for (const table of TABLES) if (!request.result.objectStoreNames.contains(table)) request.result.createObjectStore(table, { keyPath: 'id' }); };
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); opening = undefined; }; resolve(request.result); };
    request.onerror = () => reject(new Error('This browser blocks storage, so nothing can be saved here.')); request.onblocked = () => reject(new Error('Close the other OpenHiggsfield tabs and try again.'));
  });
  opening.catch(() => { opening = undefined; }); return opening;
}
async function run<T>(table: Table, mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(table, mode); const request = work(transaction.objectStore(table)); const fail = () => { const full = (transaction.error ?? request.error)?.name === 'QuotaExceededError'; reject(new Error(full ? 'This browser has no space left. Permanently delete unused files from Library Trash and try again.' : 'Could not save in this browser.')); };
    transaction.oncomplete = () => resolve(request.result); transaction.onerror = fail; transaction.onabort = fail;
  });
}
export const readAll = <T>(table: Table) => run<T[]>(table, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
export const readOne = <T>(table: Table, id: string) => run<T | undefined>(table, 'readonly', (s) => s.get(id) as IDBRequest<T | undefined>);
export class EditConflictError extends Error {
  readonly code = 'EDIT_CONFLICT';
  readonly editId: string;
  constructor(editId: string) {
    super('Another tab saved a newer version of this edit. This save was not applied. Keep this editor open and download a project archive before reloading.');
    this.name = 'EditConflictError';
    this.editId = editId;
  }
}

export class ProjectConflictError extends Error {
  readonly code = 'PROJECT_CONFLICT';
  readonly projectId: string;
  constructor(projectId: string) {
    super('Another tab saved a newer version of this project. This save was not applied. Reload Cinema or export a project copy before continuing.');
    this.name = 'ProjectConflictError';
    this.projectId = projectId;
  }
}

export const editRevision = (record: { _revision?: unknown }) =>
  Number.isSafeInteger(record._revision) && (record._revision as number) >= 0 ? record._revision as number : 0;

/** Create or compare-and-write an edit without exposing its persistence revision to callers. */
export async function writeEdit(value: { id: string }, expectedRevision: number | undefined) {
  const db = await open();
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction('edits', 'readwrite');
    const store = tx.objectStore('edits');
    const request = store.get(value.id);
    let revision = 0;
    let conflict = false;
    const fail = () => {
      const full = (tx.error ?? request.error)?.name === 'QuotaExceededError';
      reject(new Error(full
        ? 'This browser has no space left. Permanently delete unused files from Library Trash and try again.'
        : 'Could not save in this browser.'));
    };
    tx.oncomplete = () => conflict ? reject(new EditConflictError(value.id)) : resolve(revision);
    tx.onerror = fail;
    tx.onabort = fail;
    request.onsuccess = () => {
      const current = request.result as ({ _revision?: unknown } & { id: string }) | undefined;
      if (expectedRevision === undefined) {
        if (current) { conflict = true; return; }
        revision = 0;
        store.add({ ...value, _revision: revision });
        return;
      }
      if (!current || editRevision(current) !== expectedRevision) {
        conflict = true;
        return;
      }
      revision = expectedRevision + 1;
      store.put({ ...value, _revision: revision });
    };
  });
}

/** Create or compare-and-write a project without exposing its persistence revision to callers, while never writing over a film in Trash. */
export async function writeProject(value: { id: string }, expectedRevision: number | undefined) {
  const db = await open();
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction(['projects', 'projectTrash'], 'readwrite');
    const store = tx.objectStore('projects');
    const check = tx.objectStore('projectTrash').getKey(value.id);
    const request = store.get(value.id);
    let revision = 0;
    let conflict = false;
    let removed = false;
    const fail = () => {
      if (removed) {
        reject(Error('This project was moved to Trash. Reload Cinema to restore it.'));
        return;
      }
      const full = (tx.error ?? request.error)?.name === 'QuotaExceededError';
      reject(new Error(full
        ? 'This browser has no space left. Permanently delete unused files from Library Trash and try again.'
        : 'Could not save the film. Check available browser storage.'));
    };
    tx.oncomplete = () => conflict ? reject(new ProjectConflictError(value.id)) : resolve(revision);
    tx.onerror = fail;
    tx.onabort = fail;
    check.onsuccess = () => {
      if (check.result !== undefined) { removed = true; tx.abort(); }
    };
    request.onsuccess = () => {
      if (removed) return;
      const current = request.result as ({ _revision?: unknown } & { id: string }) | undefined;
      if (expectedRevision === undefined) {
        if (current) { conflict = true; return; }
        revision = 0;
        store.add({ ...value, _revision: revision });
        return;
      }
      if (!current || editRevision(current) !== expectedRevision) {
        conflict = true;
        return;
      }
      revision = expectedRevision + 1;
      store.put({ ...value, _revision: revision });
    };
  });
}

export async function write(table: Table, value: { id: string }) {
  if (table === 'edits') return writeEdit(value, undefined).then(() => undefined);
  if (table === 'projects') return writeProject(value, undefined).then(() => undefined);
  return run(table, 'readwrite', (s) => s.put(value)).then(() => undefined);
}
export interface EditDraftRecord {
  id: string;
  editId: string;
  ownerId: string;
  savedAt: number;
  edit: unknown;
}
export const readEditDraftRows = () => readAll<EditDraftRecord>('editDrafts');
export const writeEditDraftRow = (record: EditDraftRecord) => write('editDrafts', record);
export const erase = (table: Table, id: string) => run(table, 'readwrite', (s) => s.delete(id)).then(() => undefined);
export const eraseEditDraftRow = (id: string) => erase('editDrafts', id);

/** Read current copies and commit the whole selection in one transaction.
 * In particular a stale tab must not recreate an already moved record. */
export async function updateSelection<T extends {id:string},U extends {id:string}>(
  ids: string[], from: 'creations'|'trash'|'projects'|'projectTrash', to: 'creations'|'trash'|'projects'|'projectTrash', convert: (row:T)=>U,
) {
  const db=await open();
  const selection=Array.from(new Set(ids));
  if(!selection.length)throw Error('Select a file first.');
  return new Promise<U[]>((resolve,reject)=>{
    const tx=db.transaction(Array.from(new Set([from,to])),'readwrite');
    const source=tx.objectStore(from),target=tx.objectStore(to);
    const moved:U[]=[];
    let problem='The selection could not be saved. Check browser storage and retry.';
    tx.onabort=()=>reject(Error(problem));
    tx.oncomplete=()=>resolve(moved);
    for(const id of selection){
      const req=source.get(id);
      req.onsuccess=()=>{
        try{
          if(!req.result)throw Error('The selection changed in another tab. Reload Library and try again.');
          const record=convert(req.result);
          if(from===to)target.put(record);
          else {target.add(record);source.delete(id);}
          moved.push(record);
        }catch(error){problem=(error as Error).message;tx.abort();}
      };
    }
  });
}

/** Delete the listed files that no committed record mentions. This includes
 * edits made in other tabs. Never scan media blobs. */
function freeUnused(tx: IDBTransaction, ids: Iterable<string>, freed: string[]) {
  const unused = new Set(ids);
  if (!unused.size) return;
  const tables = TABLES.filter(table => table !== 'assets');
  let remaining = tables.length;
  for (const table of tables) {
    const request = tx.objectStore(table).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const record = JSON.stringify(cursor.value);
        for (const assetId of unused) if (record.includes(assetId)) unused.delete(assetId);
        if (!unused.size) return;
        cursor.continue();
      } else if (--remaining === 0) {
        for (const assetId of unused) {
          tx.objectStore('assets').delete(assetId);
          freed.push(assetId);
        }
      }
    };
  }
}

/** Check project references inside the same transaction as a permanent removal. */
export async function purgeTrashed<T>(id:string, table:'trash'|'projectTrash', sources:(entry:T)=>string[]){
  const db=await open();
  return new Promise<string[]>((resolve,reject)=>{
    const tx=db.transaction([...TABLES],'readwrite');
    const freed:string[]=[];
    tx.oncomplete=()=>resolve(freed);
    tx.onabort=()=>reject(Error('Could not remove the file. Reload Library and try again.'));
    const store=tx.objectStore(table);
    const entry=store.get(id);
    entry.onsuccess=()=>{
      if(!entry.result){tx.abort();return;}
      let ids:string[];
      try { ids = sources(entry.result); }
      catch { tx.abort(); return; }
      store.delete(id);
      freeUnused(tx,ids,freed);
    };
  });
}

/** Delete files that nothing uses any more. Resolves with the ids of those that are gone. */
export async function freeFiles(ids: string[]) {
  const db = await open();
  return new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction([...TABLES], 'readwrite');
    const freed: string[] = [];
    tx.oncomplete = () => resolve(freed);
    tx.onabort = () => reject(Error('Could not remove unused files. Reload the page and try again.'));
    freeUnused(tx, ids, freed);
  });
}

/** Delete a canvas together with the files that only its stored version still used. */
export async function deleteFlow<T>(id: string, sources: (flow: T) => string[]) {
  const db = await open();
  return new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction([...TABLES], 'readwrite');
    const freed: string[] = [];
    tx.oncomplete = () => resolve(freed);
    tx.onabort = () => reject(Error('Could not delete the canvas. Reload the page and try again.'));
    const store = tx.objectStore('flows');
    const stored = store.get(id);
    stored.onsuccess = () => {
      try {
        store.delete(id);
        if (stored.result) freeUnused(tx, sources(stored.result), freed);
      } catch { tx.abort(); }
    };
  });
}

/** Compare, change and optionally append related rows in the same transaction. */
export async function changeRow<T>(table: Table, id: string, change: (old: T, append: (row: T) => void) => T | undefined) {
  let saved: T | undefined;
  await run(table, 'readwrite', (store) => {
    const request = store.get(id);
    request.onsuccess = () => {
      if (!request.result) return;
      saved = change(request.result, row => { store.add(row); }); if (saved) store.put(saved);
    };
    return request;
  });
  return saved;
}

/** Commit media together with its project or all outputs of one generation. */
export async function writeBundle(table: 'edits' | 'projects' | 'creations', item: { id: string } | { id: string }[], media: { id: string; blob: Blob }[]) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['assets', table], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(new Error(table === 'creations'
      ? 'Could not save the result to Library. Check browser storage and free some space.'
      : 'Could not save this project and its media. Check available browser storage.'));
    try {
      for (const file of media) tx.objectStore('assets').add(file);
      const store = tx.objectStore(table);
      for (const record of Array.isArray(item) ? item : [item]) {
        // Only a generation replaces an existing record (its waiting job).
        if (table === 'creations') store.put(record);
        else store.add(table === 'edits' || table === 'projects' ? { ...record, _revision: 0 } : record);
      }
    } catch { tx.abort(); }
  });
}
