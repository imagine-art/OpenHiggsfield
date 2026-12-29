import { createStore, get, set } from 'idb-keyval';
import { useState } from 'react';
import { Doc, UndoManager } from 'yjs';

let store: ReturnType<typeof createStore> | undefined;
const storage = () => store ??= createStore('openhiggsfield-creative-drafts', 'drafts');

/** A single local document. Only its settings and an opaque file ID enter Yjs.
 * Keep the actual upload in this tab until the user explicitly saves a copy. */
export interface DraftFile { blob: Blob; name: string }
type Snapshot<T> = { fields: T; file?: DraftFile };
export class CreativeDraft<T extends object> {
  private doc = new Doc();
  private state = this.doc.getMap<{ fields: T; fileId?: number }>('draft');
  private history: UndoManager;
  private files = new Map<number, DraftFile>();
  private key: string;
  private group?: string;

  constructor(key: string, initial: T) {
    this.key = key;
    this.state.set('current', { fields:initial });
    this.history = new UndoManager(this.state);
  }
  read(): Snapshot<T> {
    const { fields, fileId } = this.state.get('current')!;
    return {fields, file:fileId === undefined ? undefined : this.files.get(fileId)};
  }
  change(patch: Partial<T>, group?: string, file?: DraftFile | null) {
    const before = this.state.get('current')!;
    if (!group || group !== this.group) this.history.stopCapturing();
    this.group = group;
    let fileId = before.fileId;
    if (file === null) fileId = undefined;
    else if (file) {
      fileId = this.files.size;
      this.files.set(fileId, file);
    }
    this.state.set('current', { fields:{ ...before.fields, ...patch }, fileId });
  }
  undo() { this.history.undo(); this.group = undefined; }
  redo() { this.history.redo(); this.group = undefined; }
  canUndo() { return this.history.canUndo(); }
  canRedo() { return this.history.canRedo(); }
  save() { return set(this.key, this.read(), storage()); }
  async reopen() {
    const saved = await get<Snapshot<T>>(this.key, storage());
    if (!saved) throw new Error('No draft saved here yet. Choose Save draft to keep one in this browser.');
    this.change(saved.fields, undefined, saved.file ?? null);
    return saved.fields;
  }
}

export function useCreativeDraft<T extends object>(key:string, initial:T) {
  const [draft] = useState(() => new CreativeDraft(key, initial));
  const [current, show] = useState(() => draft.read());
  const [message, notify] = useState('');
  const [busy, wait] = useState(false);
  const [error, report] = useState('');
  function update() { show(draft.read()); notify(''); report(''); }
  async function storeDraft(load:boolean) {
    wait(true);
    report('');
    notify('');
    try {
      if (load) {
        const fields = await draft.reopen();
        update();
        notify('Draft reopened.');
        return fields;
      }
      await draft.save();
      notify('Draft saved in this browser.');
    } catch (e) {
      report(load && e instanceof Error && e.message.startsWith('No draft')
        ? e.message : 'Could not access your draft. Allow storage in this browser and check for free space.');
    } finally { wait(false); }
  }
  return {
    ...current, busy, message, error,
    save: () => storeDraft(false), reopen: () => storeDraft(true),
    change: (patch:Partial<T>, group?:string, file?: DraftFile|null) => { draft.change(patch, group, file); update(); },
    undo: () => { draft.undo(); update(); return draft.read().fields; },
    redo: () => { draft.redo(); update(); return draft.read().fields; },
    canUndo:draft.canUndo(), canRedo:draft.canRedo()
  };
}
