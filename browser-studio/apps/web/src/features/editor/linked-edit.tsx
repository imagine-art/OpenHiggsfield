import type { MediaKind } from '@openhiggsfield/contracts';
import { browserSpeech } from '@openhiggsfield/providers';
import { addClip, asset, changeClip, clipAt, creations, edits, editDraftUpdates, EditConflictError, getEditDrafts, keep, lengthOf, moveClip, newEdit, newId, newMoment, reloadEdit, removeEditDraft, removeItem, saveEditDraft, splitAt, type Clip, type Edit, type Moment } from '@openhiggsfield/studio-core';
import { Button, Empty, IconButton, MenuItem, Pick, Pop, Range, toast } from '@openhiggsfield/ui';
import { ArrowLeft, ArrowRight, ChevronDown, Download, Film, FolderOpen, Image as ImageIcon, Maximize, Music, Pause, Play, Plus, Redo2, Scissors, Share2, SkipBack, Trash2, Type, Undo2, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { PageProps } from '../../features.ts';
import { useAsset, useLive } from '../../kit/live.ts';
import { ratioOf } from '../../kit/local.ts';
import { MediaButton } from '../../kit/media-pick.tsx';
import { clock, picture, type Media } from '../../kit/media.ts';
import { go, to } from '../../kit/router.ts';
import { ExportFormat, useExportFormat } from './export-format.tsx';
import { CaptionTools, Join, Seconds } from './controls.tsx';
import { LoudnessTools } from './loudness.tsx';
import { splitLayer } from '@openhiggsfield/studio-core';
import { LayerStage, LayerTools, LayerTrack } from './layers.tsx';
import { SoundShape, fadeStyle } from './sound-shape.tsx';
import { TrackButton } from '../../kit/follow.tsx';
import { FramingControls, shapes } from '../../kit/framing.tsx';
import { lengthOfMedia } from '../../kit/duration.ts';
import { playTimeline, exportTimeline } from '../../kit/edit-renderer/transport.ts';
import { drawFrame, Pictures } from '../../kit/edit-renderer/film.ts';
import { MomentTools, MomentTrack, Sample } from './moments.tsx';
import { PauseTools, PauseTrack, usePauses } from './pauses.tsx';
import { SceneCuts } from './scene-cuts.tsx';
import { readPosition, rememberPosition } from './position.ts';
import { editingRoomTabIdentity } from './edit-tab-identity.ts';
import { LongVideo, markExport, interruptedExport } from './long-video.tsx';
import './editor.css';
import { letter as letterOf } from '../../kit/shortcut.ts';

function Thumb({ clip }: { clip: Clip }) {
  const holder = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  const url = useAsset(seen ? clip.assetId : undefined);
  useEffect(() => {
    if (!holder.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setSeen(!!entry?.isIntersecting), { rootMargin: '100px' });
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, []);
  return <div className="edit-thumb" ref={holder}>{url && (clip.kind === 'image'
    ? <img src={url} alt="" draggable={false} />
    : <video src={url + '#t=' + (clip.from + Math.min(.1, clip.length / 2))} muted playsInline preload="metadata" />)}</div>;
}
export default function Editor({ path, query }: PageProps) {
  useLive(editDraftUpdates);
  const list = useLive(edits.items).filter(item => !item.room); const ready = useLive(edits.ready); const loaded = useLive(creations.ready); const savedEdit = list.find((e) => e.id === path[0]) ?? (path[0] ? undefined : list[0]);
  const [tabId, setTabId] = useState<string>();
  const [identityError, setIdentityError] = useState('');
  const [localDrafts, setLocalDrafts] = useState<Record<string, Edit>>({});
  const localDraftsRef = useRef(localDrafts);
  const latestSnapshotsRef = useRef(new Map<string, Edit>());
  const pendingSnapshotsRef = useRef(new Map<string, number>());
  const [conflictIds, setConflictIds] = useState<Set<string>>(new Set());
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const edit = savedEdit ? localDrafts[savedEdit.id] ?? savedEdit : undefined;
  const [time, setTime] = useState(0); const [playing, setPlaying] = useState(false); const [chosen, setChosen] = useState<string>(); const [zoom, setZoom] = useState(60); const [busy, setBusy] = useState<number>(); const canvas = useRef<HTMLCanvasElement>(null); const film = useRef<Pictures>(undefined); film.current ??= new Pictures(); const stop = useRef<AbortController>(undefined);
  const [moments, showMoments] = useState(query.get('tool') === 'moments');
  const pauses = usePauses(edit);
  const [effect, chooseEffect] = useState<string>();
  const [original, compare] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [warning, warn] = useState('');
  film.current.warn = warn;
  const tracks = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<string>();
  const [draftIds, setDraftIds] = useState<Record<string, string>>({});
  const conflictRef = useRef(new Set(conflictIds));
  const draftVersions = useRef(new Map<string, number>());
  const activeHistoryId = useRef<string | undefined>(undefined);
  const histories = useRef(new Map<string, { past: Edit[]; future: Edit[]; last: number }>());
  const [positionError, setPositionError] = useState(false);
  const grouping = useRef<Element | null>(null);
  const tools = useRef<HTMLElement>(null); const now = useRef<Edit>(undefined); now.current = edit; const past = useRef<Edit[]>([]); const future = useRef<Edit[]>([]); const last = useRef(0); const begun = useRef(false);
  const [pending, writes] = useState(0);
  const updateLocalDrafts = useCallback((update: (current: Record<string, Edit>) => Record<string, Edit>) => {
    const next = update(localDraftsRef.current);
    localDraftsRef.current = next;
    setLocalDrafts(next);
  }, []);
  const finishSnapshot = useCallback((id: string) => {
    const remaining = (pendingSnapshotsRef.current.get(id) ?? 1) - 1;
    if (remaining > 0) {
      pendingSnapshotsRef.current.set(id, remaining);
      return;
    }
    pendingSnapshotsRef.current.delete(id);
    latestSnapshotsRef.current.delete(id);
  }, []);
  const markConflict = useCallback((id: string, message: string) => {
    conflictRef.current.add(id);
    setConflictIds(new Set(conflictRef.current));
    setSaveErrors(current => ({ ...current, [id]: message }));
  }, []);
  const getTabId = useCallback(async () => {
    try {
      const id = await editingRoomTabIdentity.claim();
      setTabId(id);
      setIdentityError('');
      return id;
    } catch (error) {
      const message = (error as Error).message || 'This browser could not protect this tab’s recovery drafts.';
      setIdentityError(message);
      throw error;
    }
  }, []);
  const markLocalDraft = useCallback((draft: Edit, draftId: string) => {
    updateLocalDrafts(current => ({ ...current, [draft.id]: draft }));
    if (pendingSnapshotsRef.current.has(draft.id)) latestSnapshotsRef.current.set(draft.id, draft);
    setDraftIds(current => ({ ...current, [draft.id]: draftId }));
    markConflict(draft.id, 'This edit has an unresolved local recovery draft.');
  }, [markConflict, updateLocalDrafts]);
  useEffect(() => {
    const claim = () => {
      // getTabId shows the recovery warning. A failed reclaim also invalidates the old owner.
      void getTabId().catch(() => setTabId(undefined));
    };
    const release = () => {
      setTabId(undefined);
    };
    window.addEventListener('pageshow', claim);
    window.addEventListener('pagehide', release);
    claim();
    return () => {
      window.removeEventListener('pageshow', claim);
      window.removeEventListener('pagehide', release);
    };
  }, [getTabId]);
  const canNavigate = () => {
    const hasUnprotectedDraft = [...conflictRef.current].some(id =>
      localDraftsRef.current[id] && !getEditDrafts(id).some(record => record.ownerId === tabId),
    );
    return !hasUnprotectedDraft || window.confirm('The local recovery draft is not stored yet. Leave this edit and risk losing that work?');
  };
  const navigate = (destination: string, alreadyConfirmed = false) => {
    if (alreadyConfirmed || canNavigate()) go(destination);
  };
  const persist = useCallback((e: Edit, manual = false) => {
    const version = (draftVersions.current.get(e.id) ?? 0) + 1;
    draftVersions.current.set(e.id, version);
    latestSnapshotsRef.current.set(e.id, e);
    pendingSnapshotsRef.current.set(e.id, (pendingSnapshotsRef.current.get(e.id) ?? 0) + 1);
    updateLocalDrafts(current => ({ ...current, [e.id]: e }));
    if (conflictRef.current.has(e.id)) {
      writes(n => n + 1);
      void getTabId()
        .then(ownerId => saveEditDraft(ownerId, e))
        .then(id => setDraftIds(current => ({ ...current, [e.id]: id })))
        .catch(error => setSaveErrors(current => ({ ...current, [e.id]: (error as Error).message || 'The local recovery draft could not be saved.' })))
        .finally(() => { finishSnapshot(e.id); writes(n => n - 1); });
      return;
    }
    writes(n => n + 1);
    void edits.save(e).then(() => {
      setSaveErrors(current => {
        const next = { ...current };
        delete next[e.id];
        return next;
      });
      if (draftVersions.current.get(e.id) === version) {
        updateLocalDrafts(current => {
          const next = { ...current };
          delete next[e.id];
          return next;
        });
      }
      if (manual) toast('Edit saved in this browser.');
    }).catch(async error => {
      if (error instanceof EditConflictError) {
        markConflict(e.id, 'Another tab saved a newer version. Your local timeline is preserved here and was not saved over it.');
        const draft = latestSnapshotsRef.current.get(e.id) ?? localDraftsRef.current[e.id] ?? e;
        updateLocalDrafts(current => ({ ...current, [e.id]: draft }));
        try {
          const ownerId = await getTabId();
          const id = await saveEditDraft(ownerId, draft);
          setDraftIds(current => ({ ...current, [e.id]: id }));
        } catch (saveError) {
          setSaveErrors(current => ({ ...current, [e.id]: (saveError as Error).message || 'The local recovery draft could not be saved.' }));
        }
      } else {
        setSaveErrors(current => ({ ...current, [e.id]: (error as Error).message || 'This edit could not be saved in browser storage.' }));
      }
    }).finally(() => { finishSnapshot(e.id); writes(n => n - 1); });
  }, [finishSnapshot, getTabId, markConflict, updateLocalDrafts]);
  const put = useCallback((f: (e: Edit) => Edit, group = false) => {
    const e = now.current;
    if (!e) return;
    const next = f(e);
    if (next === e) return;
    const focus = document.activeElement;
    if (!group || grouping.current !== focus || Date.now() - last.current > 700)
      past.current = [...past.current, e].slice(-60);
    grouping.current = group ? focus : null;
    last.current = group ? Date.now() : 0;
    future.current = [];
    now.current = { ...next, updatedAt: Date.now() };
    persist(now.current);
  }, [persist]);
  const step = (from: typeof past, into: typeof past) => {
    last.current = 0;
    const e = from.current.at(-1);
    if (!e || !now.current) return;
    from.current = from.current.slice(0, -1);
    into.current = [...into.current, now.current];
    now.current = { ...e, updatedAt: Date.now() };
    persist(now.current);
  };
  const add = useCallback(async (m: { blob: Blob; kind: MediaKind; name: string; assetId?: string }) => {
    const id = now.current?.id;
    try {
      if (m.kind === 'image') (await picture(m.blob)).close();
      const full = m.kind === 'image' ? 60 : await lengthOfMedia(m.blob, m.kind);
      const assetId = m.assetId ?? (await keep(m.blob, m.name));
      if (id !== now.current?.id) return;
      put(e => addClip(e, { assetId, kind: m.kind, name: m.name, length: m.kind === 'image' ? 3 : full, full }));
    } catch (e) { toast((e as Error).message, { bad: true }); }
  }, [put]);
  useEffect(() => {
    if (!ready || !loaded || begun.current) return;
    begun.current = true;
    void (async () => {
      if (!now.current && !path[0]) {
        const e = newEdit();
        now.current = e;
        await edits.save(e);
      }
      const id = query.get('add');
      if (!id || !now.current) return;
      const c = creations.find(id);
      const blob = await asset(c?.assetId);
      if (!blob || !c) throw Error('That file is missing. Choose a different file from Library.');
      await add({ blob, kind: c.kind, name: c.prompt.slice(0, 30) || c.modelName, assetId: c.assetId });
      navigate('editor/' + now.current.id);
    })().catch(error => toast((error as Error).message, { bad: true }));
  }, [ready, loaded]);
  const total = edit ? lengthOf(edit) : 0; const ratio = ratioOf(edit?.aspect ?? '16:9'); const W = ratio >= 1 ? 1280 : Math.round(1280 * ratio); const H = Math.round(W / ratio);
  const jump = (at: number) => { setPlaying(false); setTime(at); };
  useEffect(() => { if (time > total) jump(total); }, [total]);
  useEffect(() => {
    if (!edit) return;
    const previousId = activeHistoryId.current;
    if (previousId) histories.current.set(previousId, { past: past.current, future: future.current, last: last.current });
    activeHistoryId.current = edit.id;
    const history = histories.current.get(edit.id);
    past.current = history?.past ?? [];
    future.current = history?.future ?? [];
    last.current = history?.last ?? 0;
    const view = readPosition(edit, query);
    setInterrupted(interruptedExport(edit.id)); warn('');
    setChosen(view.chosen); showMoments(view.moments);
    chooseEffect(view.effect); compare(view.original);
    jump(view.time); setZoom(view.zoom); setOpened(edit.id);
    grouping.current = null;
    if (view.scroll) {
      const id = requestAnimationFrame(() => { if (tracks.current) tracks.current.scrollLeft = view.scroll; });
      return () => cancelAnimationFrame(id);
    }
  }, [edit?.id]);
  useEffect(() => {
    if (!edit || !tabId) return;
    const recovery = getEditDrafts(edit.id).find(record => record.ownerId === tabId);
    if (recovery) {
      if (localDraftsRef.current[edit.id]) {
        markConflict(edit.id, 'This edit has an unresolved local recovery draft.');
      } else {
        markLocalDraft(recovery.edit, recovery.id);
      }
    }
  }, [edit?.id, markConflict, markLocalDraft, tabId]);
  useEffect(() => {
    const warnBeforeClose = (event: BeforeUnloadEvent) => {
      if (pending === 0 && Object.keys(localDrafts).length === 0 && conflictRef.current.size === 0) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeClose);
    return () => window.removeEventListener('beforeunload', warnBeforeClose);
  }, [pending, localDrafts]);
  useEffect(() => {
    if (!edit || edit.id !== opened || positionError) return;
    const element = tracks.current;
    function remember() {
      try {
        rememberPosition(opened!, { time, zoom, chosen, moments, effect, original, scroll: element?.scrollLeft ?? 0 });
      } catch { setPositionError(true); }
    }
    if (!playing) remember();
    element?.addEventListener('scroll', remember);
    window.addEventListener('pagehide', remember);
    return () => {
      element?.removeEventListener('scroll', remember);
      window.removeEventListener('pagehide', remember);
    };
  }, [edit?.id, opened, time, playing, zoom, chosen, moments, effect, original, positionError]);
  useEffect(() => {
    if (!edit || edit.id !== opened) return;
    if (chosen && ![...edit.clips, ...edit.sounds, ...edit.titles, ...edit.captions ?? [], ...edit.layers ?? []].some(c => c.id === chosen))
      setChosen(undefined);
    if (effect && !edit.moments?.some(m => m.id === effect)) chooseEffect(undefined);
    if (!edit.moments?.length) compare(false);
  }, [edit, chosen, effect, opened]);
  useEffect(() => { if (chosen && tools.current && tools.current.scrollHeight > tools.current.clientHeight) tools.current.querySelector('.edit-props')?.scrollIntoView({ block: 'nearest' }); }, [chosen]);
  const addLong = async (file: File, full: number) => {
    const id = edit?.id;
    const seconds = await lengthOfMedia(file, 'video');
    if (Math.abs(seconds - full) > .2) throw Error('The file has an unusual timeline. Use a video with matching sound and picture lengths.');
    const blob = file.type ? file : file.slice(0, file.size, 'video/mp4');
    const assetId = await keep(blob, file.name);
    if (now.current?.id !== id) throw Error('The edit changed. Open it again before adding your file.');
    put(e => addClip(e, { kind: 'video', assetId, name: file.name, full, length: full }));
    setZoom(14);
  };
  useEffect(() => {
    const area = tracks.current;
    const position = time * zoom;
    if (total >= 30 && area && (position < area.scrollLeft || position > area.scrollLeft + area.clientWidth - 36))
      area.scrollLeft = Math.max(0, position - area.clientWidth / 3);
  }, [playing ? Math.floor(time) : time, zoom]);
  const timer = useRef(0); timer.current = time;
  useEffect(() => {
    const preview = canvas.current;
    if (playing || !edit || !preview) return;
    let active = true;
    preview.setAttribute('aria-busy', 'true');
    void (async () => {
      try {
        await film.current!.pauseAll();
        if (active) await drawFrame(preview, edit, time, film.current!, true, original);
      } catch {
        if (active) toast('The preview could not be drawn. Check the source clip and retry.', { bad: true });
      } finally {
        if (active) preview.setAttribute('aria-busy', 'false');
      }
    })();
    return () => { active = false; preview.removeAttribute('aria-busy'); };
  }, [time, edit, playing, W, H, original]);
  useEffect(() => {
    if (!playing || !edit || !canvas.current) return;
    return playTimeline({ edit, canvas: canvas.current, pictures: film.current!, from: timer.current, original,
      tick: setTime, end: message => { setPlaying(false); if (message) toast(message, { bad: true }); } });
  }, [playing, edit, original]);
  useEffect(() => () => { stop.current?.abort(); film.current?.dispose(); }, [edit?.id]);
  const item = edit?.clips.find((c) => c.id === chosen) ?? edit?.sounds.find((c) => c.id === chosen); const title = edit?.titles.find((t) => t.id === chosen); const layer = edit?.layers?.find(l => l.id === chosen); const split = () => { if (edit && layer) {
    const next = splitLayer(edit, layer.id, timer.current);
    if (next === edit) toast('Cut inside the layer, away from its edges.'); else put(() => next);
    return;
  } const target = item ?? (edit && clipAt(edit, time)); if (target && edit) {
    const next = splitAt(edit, target.id, timer.current);
    if (next.clips.length + next.sounds.length === edit.clips.length + edit.sounds.length) toast('Cut inside a clip, away from overlaps and edges.');
    else put(() => next);
  } }; const drop = () => {
    if (moments && effect) {
      put(e => ({ ...e, moments: e.moments?.filter(m => m.id !== effect) }));
      chooseEffect(undefined);
    } else if (chosen) { put((e) => removeItem(e, chosen)); setChosen(undefined); } };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!edit || e.defaultPrevented || e.altKey || target?.closest('dialog,[role=dialog]')) return;
      const letter = letterOf(e);
      const command = e.metaKey || e.ctrlKey;
      if (command && letter === 's') { e.preventDefault(); persist(edit, true); return; }
      if (target?.closest('input, textarea, select, [contenteditable]')) return;
      if (command) {
        if (letter === 'z' || letter === 'y') {
          e.preventDefault();
          if (e.shiftKey || letter === 'y') step(future, past); else step(past, future);
        }
      } else if (e.key === ' ' && total && !target?.closest('button, a')) {
        e.preventDefault(); setPlaying(p => !p);
      } else if (letter === 's') split();
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); jump(Math.min(total, Math.max(0, time + (e.key === 'ArrowLeft' ? -1 : 1) / 24)));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const [format, setFormat] = useExportFormat();
  const exportFilm = async () => {
    if (!edit || !total || busy !== undefined) return;
    setPlaying(false);
    const control = new AbortController();
    stop.current = control;
    setBusy(0); setInterrupted(false); markExport(edit.id, true);
    try {
      await exportTimeline(edit, control.signal, setBusy, undefined, undefined, format === 'auto' ? undefined : format);
      if (!control.signal.aborted) {
        markExport(edit.id, false); toast('Exported and saved to your library.');
      } else if (now.current?.id === edit.id) setInterrupted(true);
    } catch (e) {
      if (now.current?.id === edit.id) setInterrupted(true);
      if ((e as Error).name !== 'AbortError') toast((e as Error).message, { bad: true });
    } finally { setBusy(undefined); }
  };
  const handOff = async () => {
    if (!edit) return;
    try {
      const { exportForEditors } = await import('./interchange.ts');
      const notes = await exportForEditors(edit);
      toast(notes.length ? 'Exported. Read README.txt for what to check after import.' : 'Exported the timeline and its originals.');
    } catch (error) { toast((error as Error).message, { bad: true }); }
  };
  const drag = (e: PointerEvent, clip: { id: string; start: number }, mode: 'move' | 'left' | 'right') => { e.stopPropagation(); last.current = 0; setChosen(clip.id); const x = e.clientX; const base = edit!.clips.concat(edit!.sounds).find((c) => c.id === clip.id); const text = edit!.titles.find((t) => t.id === clip.id); const picture = edit!.clips.some((c) => c.id === clip.id); let went = 0; const move = (m: globalThis.PointerEvent) => { const by = (m.clientX - x) / zoom; if (base) { if (mode === 'right') put((n) => changeClip(n, base.id, { length: base.length + by }), true); else if (mode === 'left') put((n) => changeClip(n, base.id, base.kind === 'image' ? { length: base.length - by } : { from: Math.max(0, base.from + by), length: base.length - Math.max(-base.from, by), ...(picture ? {} : { start: base.start + by }) }), true); else if (!picture) put((n) => changeClip(n, base.id, { start: base.start + by }), true); else { const i = edit!.clips.findIndex((c) => c.id === base.id); const center = base.start + base.length / 2 + by;
          const want = edit!.clips.filter((c) => c !== base && c.start + c.length / 2 < center).length - i;
          if (want !== went) { put(() => moveClip(edit!, base.id, want), true); went = want; } } } else if (text) put((n) => ({ ...n, titles: n.titles.map((t) => (t.id !== text.id ? t : mode === 'right' ? { ...t, length: Math.max(0.3, text.length + by) } : mode === 'left' ? { ...t, start: Math.max(0, text.start + by), length: Math.max(0.3, text.length - by) } : { ...t, start: Math.max(0, text.start + by) })) }), true); }; const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); };
  const seek = (e: PointerEvent<HTMLDivElement>) => { const box = e.currentTarget.getBoundingClientRect(); const at = (x: number) => setTime(Math.min(total, Math.max(0, (x - box.left) / zoom))); setPlaying(false); at(e.clientX); const move = (m: globalThis.PointerEvent) => at(m.clientX); const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); };
  if (!edit) return ready && path[0] ? <Empty title="That edit is not in this browser" action={<Button onClick={() => navigate('editor')}>Open the newest</Button>} /> : null;
  const conflicted = conflictIds.has(edit.id);
  const unsaved = !!localDrafts[edit.id] || !!saveErrors[edit.id];
  const saveError = saveErrors[edit.id];
  const selectEffect = (m?: Moment) => {
    showMoments(true);
    chooseEffect(m?.id);
    setChosen(undefined);
    compare(false);
    if (m) jump(Math.min(total, m.start + m.length / 2));
  };
  const addDemo = async (source: { blob: Blob; name: string; kind: 'video' }) => {
    const target = now.current;
    if (!target || target.clips.length) return;
    const [full, assetId] = await Promise.all([lengthOfMedia(source.blob, 'video'), keep(source.blob, source.name)]);
    if (now.current !== target) return;
    const light = { ...newMoment('light', 0, full), strength: 24, fade: 12 };
    const movement = { ...newMoment('camera', 0, full), strength: 42, fade: 15 };
    put(e => ({ ...addClip(e, { assetId, kind: 'video', name: source.name, length: full, full }),
      moments: [...(e.moments ?? []), light, movement].slice(0, 64) }));
    selectEffect(light);
  };
  const reloadSaved = async () => {
    if (pending) return;
    const editId = edit.id;
    writes(n => n + 1);
    try {
      const saved = await reloadEdit(editId);
      now.current = saved;
      past.current = []; future.current = []; last.current = 0; grouping.current = null;
      histories.current.delete(editId);
      conflictRef.current.delete(editId);
      setConflictIds(new Set(conflictRef.current));
      updateLocalDrafts(current => { const next = { ...current }; delete next[editId]; return next; });
      latestSnapshotsRef.current.delete(editId);
      setSaveErrors(current => { const next = { ...current }; delete next[editId]; return next; });
      const draftId = draftIds[editId];
      const recovery = draftId ? getEditDrafts(editId).find(record => record.id === draftId) : undefined;
      if (recovery && recovery.ownerId === tabId) await removeEditDraft(recovery.id);
      setDraftIds(current => { const next = { ...current }; delete next[editId]; return next; });
    } catch (error) {
      setSaveErrors(current => ({ ...current, [editId]: (error as Error).message }));
    } finally { writes(n => n - 1); }
  };
  const saveAsNew = async () => {
    if (pending || !now.current) return;
    writes(n => n + 1);
    const originalId = now.current.id;
    const copy: Edit = { ...now.current, id: newId('edit'), name: now.current.name + ' (recovered)', updatedAt: Date.now() };
    try {
      await edits.save(copy);
      const draftId = draftIds[originalId];
      const recovery = draftId ? getEditDrafts(originalId).find(record => record.id === draftId) : undefined;
      if (recovery && recovery.ownerId === tabId) {
        try { await removeEditDraft(recovery.id); }
        catch (error) { setSaveErrors(current => ({ ...current, [originalId]: (error as Error).message })); }
      }
      conflictRef.current.delete(originalId);
      setConflictIds(new Set(conflictRef.current));
      updateLocalDrafts(current => { const next = { ...current }; delete next[originalId]; return next; });
      latestSnapshotsRef.current.delete(originalId);
      setSaveErrors(current => {
        if (recovery && recovery.ownerId === tabId && getEditDrafts(originalId).some(record => record.id === recovery.id)) {
          return { ...current, [originalId]: current[originalId] || 'The new edit was saved, but the old recovery record could not be removed.' };
        }
        const next = { ...current };
        delete next[originalId];
        return next;
      });
      setDraftIds(current => { const next = { ...current }; delete next[originalId]; return next; });
      histories.current.delete(originalId);
      void reloadEdit(originalId).catch(error => toast((error as Error).message || 'The saved version could not be refreshed.', { bad: true }));
      go('editor/' + copy.id);
    } catch (error) {
      setSaveErrors(current => ({ ...current, [originalId]: (error as Error).message }));
    } finally { writes(n => n - 1); }
  };
  async function replaceClip(clip: Clip, file: Media) {
    try {
      if (file.kind === 'image') (await picture(file.blob)).close();
      const full = file.kind === 'image' ? Math.max(60, clip.length) : await lengthOfMedia(file.blob, file.kind);
      if (full < clip.length - .001) throw Error('Pick a file at least ' + clip.length.toFixed(2) + ' seconds long, or trim this clip first.');
      const assetId = file.assetId ?? await keep(file.blob, file.name);
      if (!now.current?.clips.includes(clip) && !now.current?.sounds.includes(clip))
        throw Error('The clip changed. Select it and replace it again.');
      put(e => changeClip(e, clip.id, {
        name: file.name, assetId, full, from: 0, kind: file.kind,
        framing: clip.framing && { ...clip.framing, track: undefined },
      }));
      jump(clip.start);
    } catch (error) { toast((error as Error).message, {bad: true}); }
    finally { URL.revokeObjectURL(file.url); }
  }
  const bring = (m: Media[]) => { void (async () => { for (const x of m) { try { await add(x); } finally { URL.revokeObjectURL(x.url); } } })(); }; const width = Math.max(total + 4, 12) * zoom; const every = Math.max(Math.ceil(total / 2000), zoom > 90 ? 1 : zoom > 40 ? 2 : 5);
  const block = (c: Clip, i: number) => {
    const enter = c.kind === 'audio' ? 0 : edit.clips[i - 1]?.transition?.length ?? 0; const leave = c.transition?.length ?? 0;
    const style = { left: c.start * zoom, width: Math.max(8, c.length * zoom - (leave ? 0 : 2)), '--enter': enter * zoom + 'px', '--leave': leave * zoom + 'px', ...fadeStyle(c, zoom) } as CSSProperties;
    return <button type="button" key={c.id} onClick={() => { setChosen(c.id); showMoments(false); compare(false); }} className={`clip clip-${c.kind}`} data-on={chosen === c.id || undefined} data-enter={enter > 0 || undefined} style={style} onPointerDown={(e) => drag(e, c, 'move')}>{c.kind !== 'audio' && <Thumb clip={c} />}<span>{c.name}</span><i className="edge" onPointerDown={(e) => drag(e, c, 'left')} /><i className="edge edge-r" onPointerDown={(e) => drag(e, c, 'right')} /></button>;
  };
  return <div className={'edit' + (moments ? ' edit-moments' : '')} onClickCapture={event => {
    const target = event.target instanceof Element ? event.target.closest('a') : null;
    if (target && !canNavigate()) {
      event.preventDefault();
      event.stopPropagation();
    }
  }}><h1 className="only-read">Editing Room</h1>
    <aside ref={tools} className="edit-tools" onPointerDownCapture={() => { last.current = 0; }}>
      <div className="row between">
        <small role="status">{pending ? 'Saving…' : unsaved ? 'Changes unsaved' : 'Autosave on'}</small>
        <Button size="small" disabled={pending > 0 || conflicted} onClick={() => persist(edit, true)}>Save edit</Button>
      </div>
      {unsaved && <p role="alert">{saveError || 'This edit could not be saved. Free space in browser storage and try again.'}</p>}
      {identityError && <p role="alert">{identityError} Your changes remain in this tab, but recovery drafts cannot be stored safely.</p>}
      {conflicted && <div role="group" aria-label="Conflict recovery">
        <Button size="small" disabled={pending > 0} onClick={() => void reloadSaved()}>Reload saved version</Button>
        <Button size="small" disabled={pending > 0} onClick={() => void saveAsNew()}>Save local work as new edit</Button>
      </div>}
      {positionError && <p role="alert">Allow browser storage to remember your playhead and selection.</p>}
      <div className="edit-tabs">
        <button type="button" aria-pressed={!moments} onClick={() => { showMoments(false); compare(false); }}>Media</button>
        <button type="button" aria-pressed={moments} onClick={() => { showMoments(true); setChosen(undefined); }}>
          Moments {edit.moments?.length || ''}
        </button>
      </div>
      {interrupted && busy === undefined && <div role="status" className="long-interrupted">The previous export stopped. Your timeline is here. Choose Export to start again.
        <Button size="small" onClick={() => { markExport(edit.id, false); setInterrupted(false); }}>Dismiss</Button></div>}
      {(!moments || !edit.clips.length) && <MediaButton accept="video" many label="Add clips" className="tool tool-main" onPick={bring}><Film size={20} />{moments ? 'Upload video to edit' : 'Add clips'}</MediaButton>}
      {(!moments || !edit.clips.length) && <LongVideo key={edit.id} add={addLong} />}
      {moments ? <MomentTools edit={edit} put={put} selected={effect} select={selectEffect} time={time} /> : <>
      <div className="tool-grid"><MediaButton accept="image" many label="Add pictures" className="tool" onPick={bring}><ImageIcon size={18} />Picture</MediaButton><MediaButton accept="audio" label="Add sound" className="tool" onPick={bring}><Music size={18} />Sound</MediaButton><button type="button" className="tool" onClick={() => { const id = newId('title'); put((e) => ({ ...e, titles: [...e.titles, { id, text: 'Your title', start: time, length: 3 }] })); setChosen(id); }}><Type size={18} />Title</button><a className="tool" href="#/motion"><Maximize size={18} />Move</a><a className="tool" href="#/video"><Film size={18} />New clip</a><a className="tool" href={to('audio', { edit: edit.id, model: browserSpeech.id })}><Volume2 size={18} />New voice</a></div>
      <LayerTools key={'layers-' + edit.id} edit={edit} put={put} chosen={chosen} select={setChosen} time={time} />
      {!layer && !edit.captions?.some((c) => c.id === chosen) && <div className="edit-props">{title ? <div className="stack"><span className="label">Title</span><textarea aria-label="Title" className="input" value={title.text} onChange={(e) => put((n) => ({ ...n, titles: n.titles.map((t) => (t.id === title.id ? { ...t, text: e.target.value } : t)) }), true)} /><div className="row" key={title.id}>{(['start', 'length'] as const).map((key) => <Seconds key={key} label={key === 'start' ? 'Start (s)' : 'Length (s)'} value={title[key]} onChange={(v) => put((e) => ({ ...e, titles: e.titles.map((t) => t.id === chosen ? { ...t, [key]: Math.max(key === 'start' ? 0 : 0.3, v) } : t) }))} />)}</div></div> : item ? <div className="stack"><strong className="cut">{item.name}</strong>
        <MediaButton label="Replace source" accept={item.kind} onPick={files => void replaceClip(item, files[0]!)}>Replace source</MediaButton>
        <small className="dim">Replaces this {item.kind === 'video' ? 'clip and its sound' : item.kind === 'audio' ? 'recording' : 'picture'} and keeps the timing.</small>
        {item.kind !== 'audio' && <FramingControls value={item.framing} change={(framing, group) => put((e) => changeClip(e, item.id, { framing }), group)} />}{item.kind === 'video' && <TrackButton key={item.id} assetId={item.assetId} framing={item.framing} change={framing => put(e => changeClip(e, item.id, { framing }))} />}{item.kind === 'video' && <SceneCuts key={[item.id, item.assetId, item.from, item.length].join('/')} edit={edit} clip={item} jump={jump} apply={next => put(() => next)} />}{item.follow && <p className="small dim">{item.follow.shotId ? 'Follows its picture' : 'Follows the picture track'}. Editing this sound’s timing unlinks it.</p>}{item.kind === 'audio' && <Seconds key={item.id} label="Start (s)" value={item.start} onChange={(start) => put((e) => changeClip(e, item.id, { start }))} />}<Range label="Length" value={item.length} min={0.2} max={item.kind === 'image' ? 20 : Math.max(0.3, item.full - item.from)} step={0.1} show={`${item.length.toFixed(1)} s`} onChange={(length) => put((e) => changeClip(e, item.id, { length }), true)} />{item.kind !== 'image' && <><Range label="Starts inside the file at" value={item.from} min={0} max={Math.max(0.1, item.full - 0.2)} step={0.1} show={`${item.from.toFixed(1)} s`} onChange={(from) => put((e) => changeClip(e, item.id, { from }), true)} /><Range label="Volume" value={item.volume} min={0} max={1} step={0.05} show={`${Math.round(item.volume * 100)}%`} onChange={(volume) => put((e) => changeClip(e, item.id, { volume }), true)} /></>}{item.kind === 'audio' && <SoundShape key={'shape-' + item.id} sound={item} change={(patch, group) => put((e) => changeClip(e, item.id, patch), group)} />}{item.kind !== 'audio' && <div className="row"><Button size="small" disabled={edit.clips[0] === item} onClick={() => put((e) => moveClip(e, item.id, -1))}><ArrowLeft size={13} />Earlier</Button><Button size="small" disabled={edit.clips.at(-1) === item} onClick={() => put((e) => moveClip(e, item.id, 1))}>Later<ArrowRight size={13} /></Button></div>}</div> : <p className="faint small">Pick something on the timeline to change it. Space plays, S cuts, Delete removes.</p>}</div>}
      <PauseTools key={'pauses-' + edit.id} edit={edit} pauses={pauses} time={time} put={put} jump={jump} />
      <CaptionTools key={edit.id} edit={edit} time={time} chosen={chosen} put={put} select={(c) => { setChosen(c.id); jump(c.start); }} drop={drop} />
      <LoudnessTools key={'loudness-' + edit.id} edit={edit} put={put} /></>}
    </aside>
    <section className="edit-view"><header className="row"><Pop label="Edits" className="btn btn-plain" width={250} face={<><FolderOpen size={15} /><ChevronDown size={13} /></>}>{(close) => <>{list.map((e) => <MenuItem key={e.id} onClick={() => { if (!canNavigate()) return; close(); navigate(`editor/${e.id}`, true); }} end={getEditDrafts(e.id).length ? `${clock(lengthOf(e))} · Recovery needed` : clock(lengthOf(e))}>{e.name}</MenuItem>)}<MenuItem icon={<Plus size={14} />} onClick={() => { if (!canNavigate()) return; close(); const e = newEdit(); void edits.save(e).then(() => navigate(`editor/${e.id}`, true)).catch(() => toast('The new edit could not be saved. Free some space and try again.', { bad: true })); }}>New edit</MenuItem><MenuItem href={to('editor')}>All projects</MenuItem><MenuItem href={to('editor/new', { copy: edit.id })}>Copy into multitrack editor</MenuItem><MenuItem href={to('community/projects', { edit: edit.id })} icon={<FolderOpen size={14} />}>Share or import timeline</MenuItem><MenuItem icon={<Download size={14} />} onClick={() => { close(); void handOff(); }}>Export for another editor</MenuItem></>}</Pop><input className="board-title" aria-label="Name" value={edit.name} onChange={(e) => put((n) => ({ ...n, name: e.target.value }), true)} /><span className="grow" /><a className="icon-btn" aria-label="Share editable timeline" title="Share editable timeline" href={to('community/projects', { edit: edit.id })}><Share2 size={15}/></a><Pick label="Shape" value={edit.aspect} values={shapes} onChange={(aspect) => put((e) => ({ ...e, aspect }))} /><ExportFormat aspect={edit.aspect} value={format} onChange={setFormat} disabled={busy !== undefined} />{busy === undefined ? <Button tone="lime" size="small" disabled={!total || !!pending || !!(edit.moments?.length && warning)} onClick={() => void exportFilm()}><Download size={14} />Export</Button> : <Button size="small" onClick={() => stop.current?.abort()}>{Math.round(busy * 100)}% · Stop</Button>}</header><div className="edit-screen">{pending > 0 && <span role="status" className="moment-pending">Saving…</span>}<canvas ref={canvas} width={W} height={H} aria-label="Preview" />{!moments && !playing && <LayerStage edit={edit} put={put} chosen={chosen} select={setChosen} time={time} width={W} height={H} />}{!total && (moments ? <Sample add={addDemo} /> : <Empty icon={<Film size={30} />} title="Start with a clip or a picture" action={<Button size="small" onClick={() => showMoments(true)}>Try a sample clip</Button>}>Cut clips, mix sound and add titles to a movie on this computer.</Empty>)}
      {!!edit.moments?.length && <div className="moment-compare">
        <button type="button" aria-pressed={original} onClick={() => compare(true)}>Original</button>
        <button type="button" aria-pressed={!original} onClick={() => compare(false)}>Edited</button>
      </div>}
      {!!edit.moments?.length && warning && <p role="alert" className="moment-warning">{warning}</p>}</div></section>
    <section className="edit-line" aria-label="Timeline"><div className="edit-bar"><IconButton label="Undo" disabled={!past.current.length} onClick={() => step(past, future)}><Undo2 size={16} /></IconButton><IconButton label="Redo" disabled={!future.current.length} onClick={() => step(future, past)}><Redo2 size={16} /></IconButton><IconButton label="Cut here (S)" disabled={!item && !layer && !clipAt(edit, time)} onClick={split}><Scissors size={16} /></IconButton><IconButton label="Delete" disabled={moments ? !effect : !chosen} onClick={drop}><Trash2 size={16} /></IconButton><span className="grow" /><IconButton label="To the start" onClick={() => jump(0)}><SkipBack size={16} /></IconButton>{total >= 30 && <Seconds label="Jump to (s)" value={time} onChange={v => jump(Math.min(total, v))} />}<button type="button" className="play"  aria-label={playing ? 'Pause' : 'Play'} disabled={!total} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={17} /> : <Play size={17} />}</button><span className="small">{clock(time)} / {clock(total)}</span><span className="grow" /><div style={{ width: 130 }}><input type="range" aria-label="Zoom" min={14} max={180} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></div></div>
      <div ref={tracks} className="tracks"><div style={{ width }} className="tracks-in"><div className="ruler" tabIndex={0} role="slider" aria-label="Playhead" aria-valuemin={0} aria-valuenow={time} aria-valuemax={total} onKeyDown={(e) => { if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); jump(e.key === 'Home' ? 0 : total); } }} onPointerDown={seek}>{Array.from({ length: Math.ceil(width / zoom / every) }, (_, i) => <span key={i} style={{ left: i * every * zoom }}>{clock(i * every)}</span>)}</div><MomentTrack edit={edit} zoom={zoom} selected={moments ? effect : undefined} select={selectEffect} put={put} />{!moments && <PauseTrack pauses={pauses} zoom={zoom} />}<div className="track track-title">{edit.titles.map((t) => <button type="button" key={t.id} onClick={() => { showMoments(false); compare(false); setChosen(t.id); }} className="clip clip-title" data-on={chosen === t.id || undefined} style={{ left: t.start * zoom, width: t.length * zoom - 2 }} onPointerDown={(e) => drag(e, t, 'move')}><span>{t.text}</span><i className="edge" onPointerDown={(e) => drag(e, t, 'left')} /><i className="edge edge-r" onPointerDown={(e) => drag(e, t, 'right')} /></button>)}</div>
        <LayerTrack edit={edit} put={put} chosen={chosen} select={id => { showMoments(false); compare(false); setChosen(id); }} zoom={zoom} />
        <div className="track track-caption" role="group" aria-label="Caption track">{edit.captions?.map((c) => <button type="button" className="clip clip-caption" key={c.id} data-on={chosen === c.id || undefined} style={{ left: c.start * zoom, width: Math.max(8, c.length * zoom - 2) }} onClick={() => { showMoments(false); compare(false); setChosen(c.id); jump(c.start); }}><span>{c.text || 'Empty caption'}</span></button>)}</div>
        <div className="track track-picture" role="group" aria-label="Picture track">{edit.clips.map(block)}{edit.clips.slice(1).map((c, i) => <Join key={c.id} edit={edit} i={i} zoom={zoom} put={put} seek={jump} />)}</div><div className="track track-sound" aria-label="Shot audio">{edit.sounds.map((sound,i) =>
          sound.follow && !sound.follow.shotId ? null : block(sound,i))}</div>
        {edit.sounds.some(c => c.follow && !c.follow.shotId) && <div className="track track-score" role="group" aria-label="Soundtrack">
          {edit.sounds.map((sound,i) => sound.follow && !sound.follow.shotId ? block(sound,i) : null)}</div>}<i className="playhead" style={{ left: time * zoom }} /></div></div></section></div>;
}
