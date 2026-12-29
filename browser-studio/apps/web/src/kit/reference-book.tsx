import type { Board } from '@openhiggsfield/contracts';
import { Button, toast } from '@openhiggsfield/ui';
import { useState } from 'react';
import { useAsset } from './live.ts';

export type Revision<T> = { value: T; at: number };
export type Book<T> = T & { versions?: Revision<T>[] };

/** Snapshots never contain other snapshots. Keep them on the shelf record so
 * deleting an original in Library cannot release media used by an older version. */
export function snapshot<T extends object>(book: Book<T>): T {
  const { versions: _history, ...page } = book;
  return page as T;
}

export function checkpoint<T extends object>(value: T, versions: Revision<T>[] = []): Book<T> {
  const page = snapshot<T>(value);
  const latest = versions.at(-1)?.value;
  if (latest && JSON.stringify(latest) === JSON.stringify(page)) return { ...page, versions };
  return { ...page, versions: [...versions, { value: page, at: Date.now() }] };
}

export function VersionMenu<T extends { name: string }>({ versions, read }: { versions: Revision<T>[]; read: (v: T) => void }) {
  const [index, choose] = useState('');
  if (!versions.length) return null;
  return <div className="row wrap">
    <select className="input" style={{ flex: 1, minWidth: 145 }} aria-label="Saved versions" value={index} onChange={e => choose(e.target.value)}>
      <option value="">Saved versions ({versions.length})</option>
      {versions.map((revision,i) => <option key={i} value={i}>v{i+1} · {revision.value.name} · {new Date(revision.at).toLocaleString()}</option>).reverse()}
    </select>
    <Button size="small" disabled={!index} onClick={() => {
      const version = versions[Number(index)];
      if (version) read(version.value);
      choose('');
    }}>Restore</Button>
  </div>;
}

export function Pic({id, alt = '', dimensions=false}: {id:string; alt?:string; dimensions?:boolean}) {
  const url = useAsset(id);
  const [size, show] = useState('');
  return url ? <>
    <img src={url} alt={alt} loading="lazy" onLoad={({currentTarget: img}) => {
      const w = img.naturalWidth, h = img.naturalHeight;
      if (dimensions) show((Math.min(w,h) < 512 ? 'Small · ' : '') + w + '×' + h);
    }}/>
    {dimensions && <small>{size}</small>}
  </> : <span className="dim small">Opening picture…</span>;
}

export const reportReference = (error: Error) => toast(error.message, { bad:true });


export function boardPrompt(board?: Board) {
  return board ? [board.note.trim(), board.palette.length ? 'Use colours ' + board.palette.join(', ') : ''].filter(Boolean).join('. ') : '';
}
