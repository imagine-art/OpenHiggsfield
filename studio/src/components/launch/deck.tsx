"use client";

import Link from "next/link";
import Markdown from "react-markdown";
import { useRef, useState } from "react";
import { ArrowUpRight, FileText } from "lucide-react";
import { useKeptDraft } from "@/lib/kept-draft";
import { outlineLimit, palettes, parseOutline, slidesFrom, slideSource, type Outline } from "./outline";
import css from "./launch.module.css";
import deck from "./deck.module.css";

const sample = "A neighborhood garden\n- Three ways to share a small plot\n\nStart with water\n- Choose a spot close to a tap\n- Check the midday shade\n\nShare the harvest\n- Pick a weekly swap day";
const ask = "Help me plan five presentation slides. Write the title on line one, then up to three short bullet points. Put a blank line between slides.";

export function Deck() {
  const [outline, set] = useState<Outline>({ text: "", palette: "Ocean" });
  const [index, select] = useState(0);
  const [error, warn] = useState("");
  const presentation = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useKeptDraft("fuobe:kept:slides", outline, parseOutline, set, o => !o.text && o.palette === "Ocean");
  const slides = slidesFrom(outline.text);
  const open = () => {
    if (!slides.length) { warn("Enter a slide title or choose Sample."); input.current?.focus(); return; }
    if (slides.length > 60) { warn("Split this outline into decks of 60 slides or fewer."); return; }
    if (slides.some(slide => slide.title.length > 100 || slide.notes.length > 440)) {
      warn("Keep each title under 101 characters and each slide under 441 characters of notes. Use a blank line for a new slide.");
      return;
    }
    select(0);
    presentation.current?.showModal();
  };
  const move = (by: number) => select(i => Math.max(0, Math.min(i + by, slides.length - 1)));
  const replace = (text: string) => { set(o => ({ ...o, text })); warn(""); };
  return <div className={css.launcher} data-starter="">
    <form className={css.compose} aria-label="Make slides" onSubmit={e => { e.preventDefault(); open(); }}>
      <div className={css.fields}>
        <div className={css.writing}>
          <label className={css.file} title="Import outline">
            <FileText size={17} />
            <input className="sr-only" type="file" accept=".txt,.md,text/plain,text/markdown" aria-label="Import outline" onChange={async e => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              if (!/\.(md|txt)$/i.test(file.name) || file.size > 48000) return warn("Choose a small Markdown or text file.");
              try {
                const text = await file.text();
                if (!text.trim() || text.length > outlineLimit) return warn("Use an outline of 1 to 12,000 characters.");
                replace(text);
              } catch { warn("Couldn’t read that file. Paste your outline instead."); }
            }}/>
          </label>
          <textarea ref={input} maxLength={outlineLimit} aria-label="Slide outline" placeholder={"Slide title\n- One short point"} rows={2} value={outline.text} onChange={e=>replace(e.target.value)} />
        </div>
        <div className={css.options}>
          <select aria-label="Palette" value={outline.palette} onChange={e => set({ ...outline, palette: palettes[e.target.selectedIndex] })}>
            {palettes.map(color => <option key={color}>{color}</option>)}
          </select>
          <button type="button" className={css.sample} onClick={() => { if (!outline.text.trim()) replace(sample); else input.current?.focus(); }}>{outline.text.trim() ? "Edit" : "Sample"}</button>
          <span>{slides.length} slides</span>
        </div>
      </div>
      <button className={css.go}>Present <ArrowUpRight size={17} /></button>
    </form>
    {error && <p role="alert" className={css.notice}>{error}</p>}
    <Link prefetch={false} className={deck.assist} href={"/chat/make?prompt=" + encodeURIComponent(ask)}>Draft with your assistant <ArrowUpRight size={16}/></Link>
    <dialog ref={presentation} className={deck.stage} aria-label="Presentation" data-theme={outline.palette}
      onKeyDown={e => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}>
      {slides.slice(0,60).map((slide,i)=><article key={i} data-active={i === index}>
        <small>{i+1} / {slides.length}</small>
        <h2>{slide.title}</h2>
        <Markdown skipHtml allowedElements={["p","strong","em","ol","ul","li","code","br"]} unwrapDisallowed>{slide.notes}</Markdown>
      </article>)}
      <footer>
        <button disabled={index===0} onClick={()=>move(-1)}>Previous</button>
        <button disabled={index>=slides.length-1} onClick={()=>move(1)}>Next</button>
        <a download="slides.md" href={"data:text/markdown;charset=utf-8," + encodeURIComponent(slideSource(outline.text).toWellFormed())}>Save outline</a>
        <button onClick={()=>window.print()}>Print / PDF</button>
        <button onClick={()=>presentation.current?.close()}>Edit slides</button>
      </footer>
    </dialog>
  </div>;
}
