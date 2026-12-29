"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, Download } from "lucide-react";
import { CHARACTER_SHEET_DRAFT_KEY } from "@/lib/character-sheet-draft";
import { readKept, saveKept, useKeptDraft } from "@/lib/kept-draft";
import { recreateHref } from "@/lib/share";
import { useStorageClaimed } from "@/components/storage-claim";
import { characterBrief, examples, fields, options, restoreDrawing, sheetWithBrief, type Drawing } from "./plan";
import { saveDrawing } from "./drawing";
import { Portrait } from "./portrait";
import s from "./studio.module.css";

type Page = "ai-avatar-generator" | "character" | "soul-intro" | "talents-intro";

function Hero({ page, look, select }: { page: Page; look: Drawing; select: (d: Drawing) => void }) {
  const [first, turn] = useState(0);
  const change = (by: number) => turn((i) => (i + examples.length + by) % examples.length);
  const samples = examples.map((_, i) => examples[(i + first) % examples.length]);
  const gallery = <div className={s.picks}>
    {samples.map((v) => <a key={examples.indexOf(v)} href="#design" aria-label={"Edit portrait " + (examples.indexOf(v) + 1)}
      onClick={() => select(v)}><Portrait look={v} /></a>)}
  </div>;
  const controls = <div className={s.controls}>
    <button type="button" aria-label="Previous portrait" onClick={() => change(-1)}><ArrowLeft size={18} /></button>
    <button type="button" aria-label="Next portrait" onClick={() => change(1)}><ArrowRight size={18} /></button>
  </div>;

  if (page === "character") return null;
  if (page === "talents-intro") return <section className={s.talent}>
    <div><Portrait look={look} /></div>
    <h1>Cast<br />your own<br />character</h1>
    <p>Design a fictional face and give it a wardrobe. Save the drawing for a title card or bring the description to Character Sheet for a series of angles.</p>
    <a className={s.start} href="#design">Start <ArrowDown size={16} /></a>
  </section>;
  if (page === "soul-intro") return <section className={s.soul}>
    {gallery}
    <h1>Portraits</h1>
    <p>Choose a starting face and explore different combinations of hair, color and clothing. The portrait changes while you work. Download the illustration directly or open the description in the studio.</p>
    <a className={s.start} href="#design">Design a look <ArrowDown size={16} /></a>
    {controls}
  </section>;
  return <section className={s.avatar}>
    <h1><span>Draw a fresh face</span> for your <span>next character</span></h1>
    <p>Start with an illustrated avatar. Try a hairstyle and a jacket, pick a background, and download a vector portrait that stays sharp at any size.</p>
    <a className={s.start} href="#design">Create an avatar <ArrowDown size={15} /></a>
    {gallery}
    {controls}
  </section>;
}

function Sheet({ brief }: { brief: string }) {
  const ready = useStorageClaimed();
  const router = useRouter();
  const [conflict, set] = useState<string>();
  const [issue, warn] = useState(false);
  function handoff(overwrite?: string) {
    if (!ready) return;
    const previous = readKept(CHARACTER_SHEET_DRAFT_KEY, (raw) => raw);
    if (previous && JSON.stringify(previous) !== overwrite) return set(JSON.stringify(previous));
    saveKept(CHARACTER_SHEET_DRAFT_KEY, sheetWithBrief(previous, brief));
    const check = readKept(CHARACTER_SHEET_DRAFT_KEY, (value) => {
      if (!value || typeof value !== "object" || !("brief" in value)) return null;
      return value.brief;
    });
    if (check !== brief) return warn(true);
    router.push("/character-sheet?mode=describe");
  }
  return <div className={s.handoff}>
    {conflict ? <>
      <p>There is already a Character Sheet draft in this tab. Replacing the description keeps its photos, details and cast settings.</p>
      <div className={s.row}>
        <Link href="/character-sheet">Open existing sheet</Link>
        <button type="button" onClick={() => handoff(conflict)}>Replace description</button>
        <button type="button" onClick={() => set(undefined)}>Cancel</button>
      </div>
    </> : <button type="button" disabled={!ready} onClick={() => handoff()}>Review in Character Sheet</button>}
    {issue && <p role="alert">This tab cannot save a draft. Copy the description into <Link href="/character-sheet?mode=describe">Character Sheet</Link>.</p>}
  </div>;
}

const labels = { face: "Skin tone", dress: "Jacket", hair: "Hair", background: "Backdrop" };

export function Studio({ page }: { page: Page }) {
  const [look, select] = useState<Drawing>(examples[0]);
  const preview = useRef<HTMLDivElement>(null);
  const brief = characterBrief(look);
  const toImage = recreateHref({ kind: "image", op: "t2i" }, brief);
  useKeptDraft("fuobe:kept:illustrated-cast", look, restoreDrawing, select, () => false);
  function save() {
    const drawing = preview.current?.querySelector("svg");
    if (drawing) saveDrawing(drawing, "portrait", 720, 900);
  }

  return <div className={s.main} data-page={page}>
    <Hero page={page} look={look} select={select} />
    <section className={s.studio} id="design">
      {page === "character" ? <h1>Character designer</h1> : <h2>Make it your own</h2>}
      <div className={s.work}>
        <div className={s.canvas} ref={preview}>
          <Portrait look={look} />
          <button type="button" onClick={save}><Download size={16} /> Download SVG</button>
        </div>
        <div className={s.choices}>
          {fields.map((key) => <div key={key} role="group" aria-label={labels[key]}>
            <h3>{labels[key]}</h3>
            <div className={s.row}>
              {options[key].map((name, i) => <button type="button" key={name} aria-pressed={look[key] === i}
                onClick={() => select({ ...look, [key]: i })}>{name}</button>)}
            </div>
          </div>)}
          <div className={s.row}>
            <button type="button" aria-pressed={look.glasses} onClick={() => select({ ...look, glasses: !look.glasses })}>Round glasses</button>
            <button type="button" onClick={() => select(examples[0])}>Restore defaults</button>
          </div>
          <h3>Character description</h3>
          <p aria-live="polite">{brief}</p>
          <Sheet brief={brief} />
          <div className={s.row}>
            {toImage && <Link href={toImage} prefetch={false}>Review in Image</Link>}
            <Link href="/ai-influencer-studio" prefetch={false}>Full character studio</Link>
            <Link href="/creators">More collections</Link>
          </div>
          <p>Your drawing stays in this browser. The studio links open tools for review. Check the model and any cost before generating.</p>
        </div>
      </div>
    </section>
  </div>;
}
