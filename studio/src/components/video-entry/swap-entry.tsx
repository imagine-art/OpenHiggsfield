"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { useIsOwner } from "@/lib/api";
import { GENJUTSU_MODES, modeOpen, type GenjutsuFeature } from "@/lib/catalog/genjutsu";
import { Scene } from "@/components/launch/art";
import s from "./swap-entry.module.css";

export function SwapEntry({ live }: { live: Partial<Record<GenjutsuFeature, boolean>> }) {
  const [choice, setChoice] = useState(0);
  const owner = useIsOwner();
  const modes = GENJUTSU_MODES.filter((m) => owner || modeOpen(m.id, (f) => !!live[f]));
  const current = modes[choice] ?? modes[0];
  return <div className={s.main}>
    <section className={s.hero}>
      <Scene mode="video" tag="swap" />
      <h1>Video swap</h1>
      <p>Change a subject or the look of a shot. Keep the action and the camera movement from your own footage.</p>
      <div><Link href="/genjutsu">Open studio</Link><a href="#modes">Explore edit modes</a></div>
    </section>
    {current && <section className={s.modes} id="modes">
      <h2>Choose what to change</h2>
      <div className={s.tabs} role="group" aria-label="Edit modes">
        {modes.map(({ id, label }, i) => <button key={id} aria-pressed={choice === i} onClick={() => setChoice(i)}>{label}</button>)}
      </div>
      <div className={s.card}>
        <div className={s.art} style={{ filter: "hue-rotate(" + 38 * choice + "deg)" }}>
          <Scene mode={choice % 2 ? "edit" : "image"} tag="swapcard" />
        </div>
        <div aria-live="polite">
          <h3>{current.label}</h3>
          <p>{current.hint}</p>
          <Link href={"/genjutsu?mode=" + current.id}>Open {current.label.toLowerCase()}<ArrowUpRight size={17} /></Link>
        </div>
      </div>
      <p>Work with a clip and references you have permission to use. Review the range and model in the studio before submitting.</p>
    </section>}
  </div>;
}
