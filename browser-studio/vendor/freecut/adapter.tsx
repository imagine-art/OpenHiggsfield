// The FreeCut application runs only inside editing-room.html. All project,
// renderer and file-system objects stay in that document.
import { createRoot } from 'react-dom/client';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './src/index.css';
import './studio.css';
import { i18nReady } from './src/i18n';
import { GlobalTooltip } from './src/components/ui/global-tooltip';
import { TooltipProvider } from './src/components/ui/tooltip';
import { Toaster } from './src/components/ui/sonner';
import { Editor } from './src/features/editor/components/editor';
import { useMediaLibraryStore } from './src/features/editor/deps/media-library';
import { useProjectStore } from './src/features/editor/deps/projects';
import { mediaLibraryService } from './src/features/media-library/services/media-library-service';
import { saveTimeline, useTimelineSettingsStore } from './src/features/editor/deps/timeline-store';
import { createClassicTrack } from './src/features/timeline/utils/classic-tracks';
import { createProjectObject } from './src/features/projects/utils/project-helpers';
import { createProject, getProject, updateProject, getAllProjects } from './src/infrastructure/storage';
import { setWorkspaceRoot } from './src/infrastructure/storage/workspace-fs/root';
import { CURRENT_SCHEMA_VERSION } from './src/shared/projects/migrations/types';
import type { Project, ProjectTimeline } from './src/types/project';
import type { MediaMetadata } from './src/types/storage';
import type { Edit } from '@openhiggsfield/studio-core';
import type { Room, RoomHost, RoomSummary } from '../../apps/web/src/features/editor/room';

let root: FileSystemDirectoryHandle;
let active: string;
let host: RoomHost;
let initialized: Promise<void> | undefined;
function initialize() {
  return initialized ??= (async () => {
    if (!navigator.storage?.getDirectory) throw Error('Use a recent browser with site storage enabled to edit video.');
    const storage = await navigator.storage.getDirectory();
    root = await storage.getDirectoryHandle('studio-edits', { create: true });
    setWorkspaceRoot(root);
    await i18nReady;
  })();
}
function describe(project: Project): RoomSummary {
  const items = project.timeline?.items ?? [];
  const frames = items.reduce((end, item) => Math.max(end, item.from + item.durationInFrames), 0);
  const { width, height, fps } = project.metadata;
  return { id: project.id, title: project.name, width, height, clips: items.length,
    duration: frames / fps, updatedAt: project.updatedAt };
}
async function read(id: string) {
  const project = await getProject(id);
  if (!project) throw Error('The project files are missing on this device. Open a saved project archive to restore them.');
  return project;
}
async function ingest(file: File) {
  // Vite exposes the editor's own copy-to-workspace path in patches/studio.mjs.
  const importer = mediaLibraryService as unknown as {
    importMediaFileToOpfs(file: File, projectId: string): Promise<MediaMetadata & { hasUnsupportedCodec?: boolean }>
  };
  const media = await importer.importMediaFileToOpfs(new File([file], file.name, {type:file.type}), active);
  if (media.hasUnsupportedCodec) throw Error('This browser cannot decode ' + file.name + '. Choose a compatible copy.');
  return media;
}

// Only straight cuts are translated directly. The host renders a master for
// linked effects or tracked framing and keeps the editable source separately.
async function create(edit: Edit) {
  const [w, h] = edit.aspect.split(':').map(Number);
  const ratio = w && h ? w / h : 16 / 9;
  const fps = 30;
  const project = createProjectObject({
    name: edit.name, width: Math.round(960 * Math.min(1, ratio)) * 2,
    height: Math.round(960 / Math.max(1, ratio)) * 2, fps,
  });
  active = project.id;
  const clips = [...edit.clips, ...edit.sounds];
  if (!clips.length) return createProject(project);
  const tracks = [createClassicTrack({ tracks: [], kind: 'video', order: 0 })];
  const timeline: ProjectTimeline = { tracks, items: [] };
  const sources = new Map<string, MediaMetadata>();
  for (const clip of clips) {
    let media = sources.get(clip.assetId);
    if (!media) {
      host.status('Copying ' + clip.name);
      const file = await host.file(clip.assetId, clip.name);
      if (!file) throw Error('Cannot find ' + clip.name + '. Restore the file and retry.');
      media = await ingest(file);
      sources.set(clip.assetId, media);
    }
    const track = clip.kind === 'audio' ? createClassicTrack({ tracks, kind: 'audio', order: tracks.length }) : tracks[0]!;
    if (clip.kind === 'audio') tracks.push(track);
    const sourceFps = media.fps || fps;
    const from = Math.round(clip.start * fps);
    timeline.items.push({
      id: crypto.randomUUID(), trackId: track.id, mediaId: media.id, type: clip.kind, label: clip.name,
      from, durationInFrames: Math.max(1, Math.round((clip.start + clip.length) * fps) - from),
      src: '', sourceWidth: media.width, sourceHeight: media.height,
      ...(clip.kind === 'image' ? {} : {
        sourceFps, sourceStart: Math.round(clip.from * sourceFps),
        sourceEnd: Math.round((clip.from + clip.length) * sourceFps),
        sourceDuration: Math.round((media.duration || clip.full) * sourceFps),
        volume: clip.volume > 0 ? 20 * Math.log10(clip.volume) : -100,
      }),
    });
  }
  project.timeline = timeline;
  return createProject(project);
}

let summaryWrite = Promise.resolve();
function sync() {
  return summaryWrite = summaryWrite.catch(() => {}).then(async () => host.saved(describe(await read(active))));
}
function report(error: unknown) {
  host.error(error instanceof Error ? error.message : 'Could not update this edit. Please save again.');
}
function show(project: Project) {
  const stored = project.schemaVersion ?? 1;
  const migration = { storedSchemaVersion: stored, currentSchemaVersion: CURRENT_SCHEMA_VERSION, requiresUpgrade: stored < CURRENT_SCHEMA_VERSION };
  const rootRoute = createRootRoute();
  const room = createRoute({ getParentRoute: () => rootRoute, path: '/editor/$projectId',
    component: () => <Editor projectId={active} project={{ id: active, name: project.name, ...project.metadata }} migration={migration} /> });
  const projects = createRoute({ getParentRoute: () => rootRoute, path: '/projects', beforeLoad: () => host.close() });
  const router = createRouter({ routeTree: rootRoute.addChildren([room, projects]),
    history: createMemoryHistory({ initialEntries: ['/editor/' + active] }) });
  return new Promise<void>((resolve, reject) => {
    window.addEventListener('room:loaded', () => resolve(), {once:true});
    window.addEventListener('room:failed', event => reject((event as CustomEvent).detail), {once:true});
    window.addEventListener('room:saved', () => void sync().catch(report));
    window.addEventListener('room:rendered', event => {
      const blob = (event as CustomEvent<Blob>).detail;
      if (blob?.size) void host.rendered(blob).catch(report);
    });
    window.addEventListener('beforeunload', e => {
      if (useTimelineSettingsStore.getState().isDirty) { e.preventDefault(); e.returnValue = true; }
    });
    createRoot(document.getElementById('root')!, { onUncaughtError(error) { report(error); reject(error); } })
      .render(<TooltipProvider><RouterProvider router={router} /><GlobalTooltip /><Toaster /></TooltipProvider>);
  });
}
const adapter: Room = {
  async open(edit, owner) {
    host = owner;
    await initialize();
    const project = edit.room ? await read(edit.room.id) : await create(edit);
    active = project.id;
    await host.saved(describe(project));
    await show(project);
  },
  async list() {
    await initialize();
    return (await getAllProjects()).map(describe);
  },
  async save() {
    await saveTimeline(active);
    await summaryWrite;
  },
  async add(file) {
    await ingest(file);
    await useMediaLibraryStore.getState().loadMediaItems();
  },
  async rename(name) {
    const project = await updateProject(active, { name });
    useProjectStore.getState().setCurrentProject(project);
    await sync();
  },
  async archive() {
    await adapter.save();
    const { exportProjectBundle } = await import('./src/features/project-bundle/services/bundle-export-service');
    const { blob } = await exportProjectBundle(active, p => host.status('Packing project · ' + Math.round(p.percent) + '%'));
    if (!blob?.size) throw Error('This project is too large to download here. Use the editor’s project export menu.');
    return blob;
  },
  async restore(file) {
    await initialize();
    const { importProjectBundle } = await import('./src/features/project-bundle/services/bundle-import-service');
    const directory = await root.getDirectoryHandle(crypto.randomUUID(), { create:true });
    const result = await importProjectBundle(new File([file], file.name, { type:file.type }), directory);
    if (result.mediaSkipped || result.conflicts.length) throw Error('Some files could not be restored. Check the archive and try again.');
    return describe(result.project);
  },
};
Object.assign(window, { editingRoom: adapter });
