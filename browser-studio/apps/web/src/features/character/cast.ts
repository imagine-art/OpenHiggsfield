import type { Board, Creation, Element, ModelSpec } from '@openhiggsfield/contracts';
import { asset, newId } from '@openhiggsfield/studio-core';
import { picture } from '../../kit/media.ts';
import { png, surface } from '../../kit/paint.ts';
import { boardPrompt, checkpoint, snapshot, type Book } from '../../kit/reference-book.tsx';
import { exportReferences } from '../../kit/reference-export.ts';

export interface ShotReview {
  id: string;
  assetId: string;
  reference: string;
  kind: 'image' | 'video';
  verdict: 'review' | 'match' | 'different';
  note: string;
  /** Store the local provenance with the shot so Library cleanup can't invalidate a review. */
  source?: Pick<Creation, 'id'|'model'|'provider'|'sourceIds'|'prompt'|'from'|'status'>;
  referenceSource?: string;
}

export interface Cast extends Element {
  aliases?: string[];
  sheets?: string[];
  board?: Board;
  reviews?: ShotReview[];
}

export const blank = (): Cast => ({
  id:newId('el'), kind:'character', name:'', about:'', wardrobe:'', imageIds:[], createdAt:Date.now(),
});

export function saveVersion(original: Book<Cast> | undefined, edited: Cast) {
  const name = edited.name.trim();
  const aliases = new Set([...(original?.aliases ?? []), ...(edited.aliases ?? [])]);
  if (original?.name) aliases.add(original.name);
  aliases.delete(name);
  const data = { ...edited, name, aliases:[...aliases], wardrobe: edited.kind === 'character' ? edited.wardrobe : '' };
  let versions = original?.versions;
  if (!versions?.length && original) versions = checkpoint<Cast>(snapshot<Cast>(original)).versions;
  return checkpoint<Cast>(data, versions);
}

export function reviewShot(shot: Creation, reference: string, referenceSource?: string): ShotReview {
  if (!shot.assetId || shot.status !== 'done' || shot.kind === 'audio' || shot.assetId === reference)
    throw Error('Choose a finished shot different from the original reference.');
  const { id, assetId, kind, provider, model, sourceIds, from, prompt, status } = shot;
  return { id, assetId, kind, reference, referenceSource, verdict:'review', note:'',
    source:{ id, provider, model, sourceIds, from, prompt, status } };
}

export function acceptsCast(m: ModelSpec) {
  const { start, references, end, video, audio } = m.slots;
  return Boolean(m.promptKey && (references || start) && !(references?.required && start?.required)
    && !end?.required && !video?.required && !audio?.required);
}

export function castPlan(cast: Cast, model: ModelSpec, scene: string, sheet: boolean) {
  const { references, start } = model.slots;
  const useStart = Boolean(start?.required || !references);
  const count = useStart ? 1 : Math.min(3, references?.list ? references.max : 1);
  const ids = [...new Set([...cast.imageIds, ...(!sheet && cast.sheets?.length ? [cast.sheets[0]!] : [])])].slice(0,count);
  const prompt = [
    sheet ? 'Make one clean character sheet. Show full front, side and back views with three close portraits on a light neutral background. No lettering.'
      : scene.trim(),
    'Keep the subject consistent with the reference pictures.', cast.name, cast.about,
    cast.wardrobe && 'Clothes: ' + cast.wardrobe, boardPrompt(cast.board),
  ].filter(Boolean).join(' ');
  return { ids, prompt, useStart };
}

function mediaFor(cast: Cast) {
  return [...cast.imageIds, ...cast.sheets ?? [], ...cast.board?.imageIds ?? [], ...(cast.reviews ?? []).flatMap(r => [r.assetId, r.reference])];
}

/** A printable index of the current references. The accompanying archive also
 * contains each unmodified original, version, moodboard and shot review. */
async function sheetPreview(cast: Cast) {
  const margin = 44;
  const columns = Math.min(4,cast.imageIds.length);
  const width = 1600;
  const cell = (width - 2 * margin) / columns;
  const height = Math.min(cell * 1.25, 1000);
  const ctx = surface(width, 180 + Math.ceil(cast.imageIds.length / columns) * height);
  ctx.fillStyle = '#17191b';
  ctx.fillRect(0,0,width,ctx.canvas.height);
  ctx.fillStyle = '#f5f5f1';
  ctx.font = '600 50px sans-serif';
  ctx.fillText(cast.name,margin,72,width-2*margin);
  ctx.font = '26px sans-serif';
  ctx.fillStyle = '#b3babd';
  ctx.fillText([cast.about,cast.wardrobe].filter(Boolean).join(' · '),margin,112,width-2*margin);
  for (const [i,id] of cast.imageIds.entries()) {
    const blob = await asset(id);
    if (!blob) throw Error('A reference is missing. Restore it or remove it from this sheet.');
    const frame = await picture(blob);
    try {
      const scale = Math.min((cell - 12)/frame.width,(height - 12)/frame.height);
      const w = frame.width * scale, h = frame.height * scale;
      ctx.drawImage(frame,margin+(i%columns)*cell+(cell-w)/2,136+Math.floor(i/columns)*height+(height-h)/2,w,h);
    } finally { frame.close(); }
  }
  return png(ctx.canvas);
}

export async function exportCast(cast: Book<Cast>) {
  const media = [...mediaFor(cast), ...(cast.versions ?? []).flatMap(v => mediaFor(v.value))];
  const extra = cast.imageIds.length ? { 'sheet.png':await sheetPreview(cast) } : undefined;
  return exportReferences('cast-review',cast,media,extra);
}
