import type { ModelSpec } from '@openhiggsfield/contracts';
import { providerById } from '@openhiggsfield/providers';
import { sources } from '@openhiggsfield/studio-core';
import { Badge, Dialog, SearchBox } from '@openhiggsfield/ui';
import { AudioLines, Check, ChevronDown, Clock, Image as ImageIcon, Maximize, Video, Volume2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLive } from './live.ts';
import { askForSetup, LISTED_ON } from './studio.ts';
import type { Draft } from './draft.ts';

/** A round mark with the maker's first letters. Real logos belong to their owners and are not copied here. */
export function MakerMark({ name, size = 32 }: { name: string; size?: number }) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return <span className="maker" aria-hidden style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(140deg, hsl(${h} 45% 34%), hsl(${(h + 40) % 360} 50% 18%))` }}>{(name.match(/[\p{L}\p{N}]/gu) ?? ['?']).slice(0, 2).join('')}</span>; }
export const facts = (m: ModelSpec) => [m.resolution?.values.at(-1), m.duration && `${m.duration.values[0]}–${m.duration.values.at(-1)} s`, m.sound && 'Sound', m.slots.start && (m.slots.end ? 'First + last frames' : 'Start frame'), m.slots.references && `${m.slots.references.max} ref${m.slots.references.max > 1 ? 's' : ''}`].filter(Boolean) as string[];
const KINDS = { image: ImageIcon, video: Video, audio: AudioLines };
export function ModelDialog({ open, onClose, draft }: { open: boolean; onClose: () => void; draft: Pick<Draft, 'models' | 'model' | 'choose' | 'kind'> & Partial<Pick<Draft,'automatic'|'selectProvider'>> }) {
  const [find, setFind] = useState(''); const on = useLive(sources); const Icon = KINDS[draft.kind];
  const [mode, filter] = useState('All');
  const filters = ['All', 'Local', 'Connected', ...(draft.kind === 'audio' ? [] : ['References']),
    ...(draft.kind === 'video' ? ['First + last frames', 'Sound'] : [])];
  const groups = useMemo(() => {
    const want = find.trim().toLowerCase();
    const map = new Map<string, ModelSpec[]>();
    for (const m of draft.models) {
      const provider = providerById(m.provider);
      if (mode === 'Local' && !provider?.local) continue;
      if (mode === 'Connected' && provider?.needs !== 'none' && !on[m.provider]?.on) continue;
      if (mode === 'References' && !m.slots.references) continue;
      if (mode === 'First + last frames' && !(m.slots.start && m.slots.end)) continue;
      if (mode === 'Sound' && !m.sound) continue;
      if (want && ![m.name, m.maker, m.id, m.provider, provider?.name].join(' ').toLowerCase().includes(want)) continue;
      map.set(m.provider, [...(map.get(m.provider) ?? []), m]);
    }
    return [...map];
  }, [draft.models, find, mode, on]);
  const automatic = open ? draft.automatic?.() : undefined;
  return (
    <Dialog open={open} onClose={onClose} title="Models" width={760}>
      <div className="stack"><SearchBox value={find} onChange={setFind} label="Search models" data-focus />
        {draft.automatic&&!find&&mode==='All'&&<button type="button" className="big-row" onClick={()=>{
          onClose();
          if(automatic)draft.choose(automatic);
          else askForSetup(draft.kind, draft.selectProvider);
        }}>
          <Icon size={20}/><span className="grow"><strong>Choose automatically</strong>
            <small>{automatic?'Use '+automatic.name+' on this device':'Connect an API or find a model on your computer'}</small>
          </span>
        </button>}
        <div role="group" aria-label="Model filters" className="row wrap">
          {filters.map((label) => <button className="pill" type="button" key={label} aria-pressed={mode === label} onClick={() => filter(label)}>{label}</button>)}
        </div>
        {groups.map(([id, models]) => { const p = providerById(id); const ready = p?.needs === 'none' || Boolean(on[id]?.on); return <section key={id}><div className="row between" style={{ margin: '8px 0' }}><h3 className="label">{p?.name} {ready ? <Badge>{p?.needs === 'none' ? 'Built in' : 'Connected'}</Badge> : <Badge tone="soft">Not connected</Badge>}</h3><span className="small faint">{ready ? `${models.length} model${models.length === 1 ? '' : 's'}` : p?.local ? 'Free, on your computer' : `Public list from ${LISTED_ON}`}</span></div><div className="model-list">{models.map((m) => <button key={m.id} type="button" className="model-row" aria-pressed={m === draft.model} onClick={() => { draft.choose(m); setFind(''); filter('All'); onClose(); }}><MakerMark name={m.maker || m.name} /><span className="grow"><strong>{m.name}</strong><small>{m.about.split(/(?<=\.)\s/)[0]?.slice(0, 110) || m.maker}</small><span className="facts">{facts(m).map((f) => <i key={f}>{/s$/.test(f) && f.includes('–') ? <Clock size={10} /> : f === 'Sound' ? <Volume2 size={10} /> : /\d(p|k|K|P)$/.test(f) ? <Maximize size={10} /> : <Icon size={10} />}{f}</i>)}</span></span>{m === draft.model && <Check size={16} />}</button>)}</div></section>; })}
        {!groups.length && <p className="dim">No model matches. Try another filter or connect a source.</p>}
      </div>
    </Dialog>
  );
}
export function ModelChip({ draft, look = 'chip' }: { draft: Draft; look?: 'chip' | 'row' }) { const [open, setOpen] = useState(false); const m = draft.model; return <><button type="button" className={look === 'chip' ? 'chip' : 'big-row'} aria-label={`Model: ${m?.name ?? 'none'}`} onClick={() => setOpen(true)}>{look === 'row' ? <><MakerMark name={m?.maker || m?.name || '?'} size={34} /><span className="grow"><small>Model</small><strong className="cut">{m?.name ?? 'Choose a model'}</strong></span></> : <><MakerMark name={m?.maker || m?.name || '?'} size={18} /><span className="cut">{m?.name ?? 'Choose a model'}</span></>}<ChevronDown size={14} className="faint" /></button><ModelDialog open={open} onClose={() => setOpen(false)} draft={draft} /></>; }
