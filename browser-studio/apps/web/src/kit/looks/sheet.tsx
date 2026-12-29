import { asset, keep } from '@openhiggsfield/studio-core';
import { Button, toast } from '@openhiggsfield/ui';
import { strToU8, Zip, ZipPassThrough } from 'fflate';
import { useState } from 'react';
import { ending, picture, save, type Media } from '../media.ts';

export function report(error: unknown) {
  toast(error instanceof Error ? error.message : 'Could not save. Check the available space in this browser.', { bad: true });
}

export async function requiredPicture(id: string) {
  const file = await asset(id);
  if (!file || !file.type.startsWith('image/')) throw Error('A picture is missing. Remove it and add the original again.');
  return file;
}

export async function storePictures(media: Media[], existing: string[], limit = Infinity) {
  try {
    const ids = new Set(existing);
    if (existing.length + media.length > limit) throw Error(`Choose up to ${limit - existing.length} more pictures.`);
    for (const item of media) {
      const bitmap = await picture(item.blob);
      bitmap.close();
      ids.add(item.assetId ?? await keep(item.blob, item.name));
    }
    return [...ids];
  } finally {
    media.forEach(item => URL.revokeObjectURL(item.url));
  }
}

export function reorder(ids: string[], from: number, to: number) {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function HistoryActions({ history, busy }: {
  history: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };
  busy?: boolean;
}) {
  return <>
    <Button size="small" disabled={busy || !history.canUndo} onClick={() => history.undo()}>Undo</Button>
    <Button size="small" disabled={busy || !history.canRedo} onClick={() => history.redo()}>Redo</Button>
  </>;
}

interface Sheet {
  name: string;
  details: string;
  imageIds: string[];
  palette?: string[];
  settings?: object;
}

const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** A printable contact sheet and the original files. All links stay inside the archive. */
export async function sheetZip(sheet: Sheet, read = requiredPicture, clip?: Blob) {
  const parts: Blob[] = [];
  const zip = new Zip((error, bytes) => {
    if (error) throw error;
    parts.push(new Blob([new Uint8Array(bytes)]));
  });
  function add(path: string, bytes: Uint8Array) {
    const entry = new ZipPassThrough(path);
    zip.add(entry);
    entry.push(bytes, true);
  }
  const files: string[] = [];
  for (const id of sheet.imageIds) {
    const original = await read(id);
    const extension = original.type === 'image/gif' ? 'gif' : original.type === 'image/avif' ? 'avif' : ending(original.type);
    const path = 'pictures/' + String(files.length + 1).padStart(2, '0') + '.' + extension;
    files.push(path);
    add(path, new Uint8Array(await original.arrayBuffer()));
  }
  const colors = (sheet.palette ?? []).filter(hex => /^#[\da-f]{6}$/i.test(hex));
  const motion = clip ? 'motion.' + ending(clip.type) : undefined;
  if (clip && motion) add(motion, new Uint8Array(await clip.arrayBuffer()));
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <title>${escape(sheet.name)}</title><style>
    body { font: 18px system-ui; margin: 5%; overflow-wrap: anywhere; }
    p { white-space: pre-wrap; } section { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 24px; }
    span { flex: 1; text-align: center; padding-top: 6px; border-top: 42px solid; }
    main { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(230px,100%),1fr)); gap: 12px; }
    img { width: 100%; max-height: 65vh; object-fit: contain; break-inside: avoid; }
  </style><h1>${escape(sheet.name)}</h1><p>${escape(sheet.details)}</p>
  <section>${colors.map(hex => `<span style="border-color:${hex}">${hex}</span>`).join('')}</section>
  <main>${files.map((path,i) => `<a href="${path}"><img alt="Picture ${i + 1}" src="${path}"></a>`).join('')}</main>
  ${motion ? `<video controls style="width:100%;max-height:65vh" src="${motion}"></video>` : ''}</html>`;
  add('index.html', strToU8(html));
  add('details.json', strToU8(JSON.stringify({ ...sheet, imageIds: undefined, files, motion }, null, 2)));
  zip.end();
  return new Blob(parts, { type: 'application/zip' });
}

export function SheetButton({ sheet, disabled, photo, clip }: { sheet: Sheet; disabled?: boolean; photo?: Blob; clip?: Blob }) {
  const [busy, wait] = useState(false);
  async function download() {
    wait(true);
    try {
      const name = sheet.name.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 64) || 'references';
      const read = async (id: string) => id === 'upload' && photo ? photo : requiredPicture(id);
      save(await sheetZip(sheet, read, clip), name + '.zip');
    } catch (e) { report(e); }
    finally { wait(false); }
  }
  return <Button size="small" disabled={disabled} busy={busy} onClick={() => void download()}>Export sheet</Button>;
}
