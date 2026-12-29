import type { MediaKind } from './model.ts';
import type { JobHandle } from './provider.ts';

/** One thing the user made, or is waiting for. */
export interface Creation {
  id: string;
  kind: MediaKind;
  status: 'waiting' | 'running' | 'done' | 'failed';
  prompt: string;
  provider: string;
  model: string;
  modelName: string;
  /** Which page made it, such as "cinema" or "apps/relight". */
  from: string;
  createdAt: number;
  note?: string;
  error?: string;
  handle?: JobHandle;
  /** Local reference for rendering a completed draft at full quality. */
  generationId?: string;
  assetId?: string;
  favourite?: boolean;
  /** Private Library annotations. They never replace the original generation prompt. */
  title?: string;
  collection?: string;
  description?: string;
  sourceIds?: string[];
  /** Local link back to the editable timeline, if one exists. */
  editId?: string;
  aspect?: string;
  seed?: number;
  resolution?: string;
  duration?: string;
  voice?: string;
}

/** A person, place or thing that has to look the same every time. */
export interface Element {
  id: string;
  kind: 'character' | 'location' | 'prop';
  /** Used in prompts as @name. */
  name: string;
  about: string;
  wardrobe: string;
  imageIds: string[];
  createdAt: number;
}

export interface Board { id: string; name: string; note: string; imageIds: string[]; palette: string[]; createdAt: number }
