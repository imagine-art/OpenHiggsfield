"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { IntentLink } from "@/components/intent-link";
import { withPreset } from "@/lib/motion-mix";

type Choice = { id: string; name: string };
type Blend = { move: string; effect: string; blend: number };
const field = "h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function MotionMixer({ moves, effects }: { moves: Choice[]; effects: Choice[] }) {
  const defaults = { move: moves[0].id, effect: effects[0].id, blend: 60 };
  const [value, setValue] = useState<Blend>(defaults);
  const [missing, setMissing] = useState(false);
  useLayoutEffect(() => {
    const query = new URLSearchParams(location.search);
    const move = query.get("move"), effect = query.get("effect"), raw = query.get("blend");
    if (!move && !effect && !raw) return;
    const first = moves.find(item => item.id === move);
    const second = effects.find(item => item.id === effect);
    const blend = raw && /^(?:[1-9][05]|100)$/.test(raw) ? Number(raw) : 60;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore this page's saved selection before its first paint
    setValue({ move: (first ?? moves[0]).id, effect: (second ?? effects[0]).id, blend });
    setMissing(!!((move && !first) || (effect && !second) || (raw && String(blend) !== raw)));
  }, [moves, effects]);

  const change = (next: Partial<Blend>, reset = false) => {
    const choice = { ...value, ...next };
    setValue(choice);
    setMissing(false);
    const url = new URL(location.href);
    for (const [key, setting] of Object.entries(choice)) {
      if (reset) url.searchParams.delete(key);
      else url.searchParams.set(key, String(setting));
    }
    window.history.replaceState(null, "", url);
  };
  const href = withPreset("/video", value.move, { mix: { presetId: value.effect, strength: value.blend / 100 } });
  return (
    <div className="rounded-2xl border bg-card p-4 sm:p-5">
      <div className="grid min-w-0 items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          Camera motion
          <select className={field} value={value.move} onChange={e => change({ move: e.target.value })}>
            {moves.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          Visual effect
          <select className={field} value={value.effect} onChange={e => change({ effect: e.target.value })}>
            {effects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          <span className="flex justify-between">Effect strength <span className="tabular-nums">{value.blend}%</span></span>
          <input className="h-11 w-full accent-primary" type="range" min="10" max="100" step="5" aria-label="Effect strength" aria-valuetext={value.blend + "%"} value={value.blend} onChange={e => change({ blend: Number(e.target.value) })} />
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={() => change(defaults, true)} aria-label="Reset mix" className="grid size-11 shrink-0 place-items-center rounded-full border hover:bg-muted">
            <RotateCcw className="size-4" />
          </button>
          <IntentLink href={href} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
            Open in Video <ArrowRight className="size-4" />
          </IntentLink>
        </div>
      </div>
      {missing && <p role="status" className="mt-3 text-sm">That mix has an unavailable option. Review the replacement before opening Video.</p>}
    </div>
  );
}
