import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  editRevision,
  erase,
  readOne,
  write,
  writeProject,
} from '../src/database.ts';
import {
  exportBundle,
  newProject,
  normalizeProject,
  ProjectConflictError,
  projects,
} from '../src/index.ts';

describe('Cinema project cross-tab concurrency', () => {
  beforeEach(async () => {
    const existing = await readOne<{ id: string }>('projects', 'proj_test');
    if (existing) await erase('projects', 'proj_test');
    const trashed = await readOne<{ id: string }>('projectTrash', 'proj_test');
    if (trashed) await erase('projectTrash', 'proj_test');
  });

  it('creates a project at revision 0 and advances sequentially on valid saves', async () => {
    const project = newProject({ id: 'proj_test', title: 'Initial' });
    const rev0 = await writeProject(project, undefined);
    expect(rev0).toBe(0);

    const rev1 = await writeProject(newProject({ id: 'proj_test', title: 'Update 1' }), rev0);
    expect(rev1).toBe(1);

    const rev2 = await writeProject(newProject({ id: 'proj_test', title: 'Update 2' }), rev1);
    expect(rev2).toBe(2);

    const stored = await readOne<typeof project & { _revision?: number }>('projects', 'proj_test');
    expect(stored?.title).toBe('Update 2');
    expect(stored?._revision).toBe(2);
  });

  it('rejects a stale tab write with ProjectConflictError and preserves newer changes', async () => {
    const initial = newProject({ id: 'proj_test', title: 'Shared' });
    const rev0 = await writeProject(initial, undefined);

    // Tab A saves a newer change
    const rev1 = await writeProject(newProject({ id: 'proj_test', title: 'Tab A newer' }), rev0);
    expect(rev1).toBe(1);

    // Tab B attempts to save using its stale revision (rev0)
    await expect(writeProject(newProject({ id: 'proj_test', title: 'Tab B stale' }), rev0)).rejects.toBeInstanceOf(ProjectConflictError);

    // Latest persisted project can be recovered intact
    const latest = await readOne<typeof initial & { _revision?: number }>('projects', 'proj_test');
    expect(latest?.title).toBe('Tab A newer');
    expect(editRevision(latest!)).toBe(1);
  });

  it('allows only one winner when two competing writes race on the same revision', async () => {
    const initial = newProject({ id: 'proj_test', title: 'Shared' });
    const rev0 = await writeProject(initial, undefined);

    const results = await Promise.allSettled([
      writeProject(newProject({ id: 'proj_test', title: 'Writer A' }), rev0),
      writeProject(newProject({ id: 'proj_test', title: 'Writer B' }), rev0),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toBeInstanceOf(ProjectConflictError);

    const stored = await readOne<typeof initial & { _revision?: number }>('projects', 'proj_test');
    expect(['Writer A', 'Writer B']).toContain(stored?.title);
    expect(editRevision(stored!)).toBe(1);
  });

  it('prevents a trashed project from being resurrected by a save', async () => {
    const project = newProject({ id: 'proj_test', title: 'Trashed' });
    await write('projectTrash', { ...project, removedAt: Date.now() } as { id: string });

    await expect(writeProject(project, undefined)).rejects.toThrow('This project was moved to Trash.');
    expect(await readOne('projects', 'proj_test')).toBeUndefined();
  });

  it('handles legacy project records without _revision metadata', async () => {
    const legacy = newProject({ id: 'proj_test', title: 'Legacy' });
    // Simulate a pre-OHF-3 record stored without _revision
    const db = await import('../src/database.ts').then(m => m.open());
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('projects', 'readwrite');
      tx.objectStore('projects').put(legacy);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const rev1 = await writeProject(newProject({ id: 'proj_test', title: 'Migrated' }), 0);
    expect(rev1).toBe(1);
    const stored = await readOne<typeof legacy & { _revision?: number }>('projects', 'proj_test');
    expect(stored?.title).toBe('Migrated');
    expect(stored?._revision).toBe(1);
  });

  it('strips _revision from loaded shelf items and exported bundles', async () => {
    const project = newProject({ id: 'proj_test', title: 'Exportable' });
    await writeProject(project, undefined);
    await projects.load();

    const loaded = projects.find('proj_test');
    expect(loaded).toBeDefined();
    expect((loaded as unknown as Record<string, unknown>)._revision).toBeUndefined();

    const { file } = await exportBundle(loaded!);
    const parsed = JSON.parse(await file.text()) as { project: Record<string, unknown> };
    expect(parsed.project._revision).toBeUndefined();
    expect(normalizeProject(parsed.project).title).toBe('Exportable');
  });
});
