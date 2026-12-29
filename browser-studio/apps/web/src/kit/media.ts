import type { MediaKind } from '@openhiggsfield/contracts';
import { asset, creations, type Drawing } from '@openhiggsfield/studio-core';
/** A file the user picked for a form. */
export interface Media { blob: Blob; url: string; name: string; kind: MediaKind; assetId?: string; drawing?: Drawing; flat?: Blob }
export const kindOf = (blob: Blob): MediaKind | undefined => { const k = blob.type.split('/')[0]; return k === 'image' || k === 'video' || k === 'audio' ? k : undefined; };
export const LIMIT = 100 * 1024 * 1024;
export function checkMedia(blob: Blob, name: string) { const kind = kindOf(blob); if (!kind) throw new Error(`${name} is not a picture, clip or sound this app can use.`); if (blob.size > LIMIT) throw new Error(`${name} is larger than 100 MB.`); if (blob.type === 'image/svg+xml') throw new Error('Save drawings as PNG or JPEG first.'); return kind; }
export function toMedia(blob: Blob, name = 'file', assetId?: string): Media { const kind = checkMedia(blob, name); return { blob, url: URL.createObjectURL(blob), name, kind, ...(assetId ? { assetId } : {}) }; }
export async function fromCreation(id: string | null | undefined): Promise<Media | undefined> { if (!id) return undefined; await creations.load(); const c = creations.find(id); const blob = await asset(c?.assetId); return blob ? toMedia(blob, c!.modelName || 'from your library', c!.assetId) : undefined; }
export const input = (m: Media | undefined) => (m ? {
  ...(m.drawing?.send && m.flat ? { blob: m.flat, name: 'marked.png' } : { blob: m.blob, name: m.name }),
  ...(m.assetId ? { assetId: m.assetId } : {}),
} : undefined);
export function save(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); }
export const ending = (type: string) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/mov': 'mov', 'video/x-matroska': 'mkv', 'video/matroska': 'mkv', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/aacp': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'application/x-subrip': 'srt', 'text/vtt': 'vtt' })[type.split(';')[0]!.trim().toLowerCase()] ?? 'bin';
export const fileName = (words: string, type: string) => `${words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 48) || 'openhiggsfield'}.${ending(type)}`;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export async function picture(blob: Blob): Promise<ImageBitmap> { try { return await createImageBitmap(blob); } catch { throw new Error('That picture could not be opened.'); } }
