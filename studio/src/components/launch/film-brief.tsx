"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Aperture, Clapperboard } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { engineForNextPage, useHydrated } from "@/lib/api";
import { RailStudy } from "./film-art";
import { filmDraft, frames } from "./film-draft";
import css from "./film-brief.module.css";

const studies = [
  { title: "Last connection", detail: "Backlight at sunset", prompt: "An overnight train on a stone viaduct above the bay, long amber sunset, low angle, fine film grain" },
  { title: "Blue hour", detail: "A ribbon of light", prompt: "Train windows like points of gold above a sleeping city, long lens, deep indigo shadows, moon in the distance" },
  { title: "The early express", detail: "Mist in the valley", prompt: "The first commuter train emerges from silver sea mist, wide view across the water, pale morning light and cool greens" },
];
const next = [
  ["/cinema", "Direct another shot", "Select a lens and light a scene."],
  ["/storyboard", "Plan a sequence", "Arrange shots across a board."],
  ["/video", "Bring the shot to life", "Add a starting frame and describe the motion."],
] as const;

export function FilmBrief() {
  const router = useRouter();
  const interactive = useHydrated();
  const [show, setShow] = useState(false);
  const [scene, setScene] = useState(0);
  const [frame, setFrame] = useState<string>(frames[0]);
  const [picture, setPicture] = useState<SlotValue | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (picture?.uploading) return;
    try {
      const url = filmDraft(text, frame, picture?.ref);
      engineForNextPage("open");
      router.push(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check the shot description and try again.");
    }
  }
  return <div role="main" className={css.main}>
    <section className={css.hero}>
      <RailStudy hour={scene}/>
      <span className={css.mark}><Aperture size={26}/> Film studies</span>
      <div className={css.caption}>
        <h1>Film portrait</h1>
        <p>Describe a moment and frame it like a film still. Choose a wide crop or bring your own starting picture.</p>
        <button disabled={!interactive} type="button" onClick={() => setShow(true)}><Clapperboard size={18}/> Set up a shot</button>
      </div>
    </section>
    <section className={css.rail} aria-labelledby="rail-title">
      <h2 id="rail-title">One shot, three lights</h2>
      <div className={css.cards}>
        {studies.map((item, i) => <button key={item.title} disabled={!interactive} type="button" onClick={() => { setScene(i); setText(item.prompt); setError(""); setShow(true); }}>
          <RailStudy hour={i}/>
          <span>{item.detail}<strong>{item.title} <ArrowUpRight size={22}/></strong></span>
        </button>)}
      </div>
      <p>Illustrated studies. Pick one to try its shot description in the studio.</p>
    </section>
    <section className={css.rail} aria-labelledby="next-title">
      <h2 id="next-title">After the first frame</h2>
      <div className={css.links}>{next.map(([path, label, detail]) => <Link key={path} href={path}>
        <strong>{label} <ArrowUpRight size={20}/></strong>{detail}
      </Link>)}</div>
    </section>
    <Dialog open={show} onOpenChange={setShow}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>Set up a shot</DialogTitle>
        <DialogDescription>Review the open model and its settings in the studio before you generate.</DialogDescription>
        <div className={css.input}>
          <MediaSlot slotKey="film-start" label="Picture" kind="image" value={picture} onChange={(v) => { setPicture(v); setError(""); }}/>
          <p>{picture ? "This picture opens in Qwen Edit. Describe the look you want to give it." : "Use Film portrait for a text prompt. Add a picture to work in Qwen Edit instead."}</p>
        </div>
        <form className={css.brief} onSubmit={submit}>
          <label>Shot description
            <textarea placeholder={studies[scene]!.prompt} value={text} onChange={e => { setText(e.target.value); setError(""); }} rows={4} maxLength={1600}/>
          </label>
          {!picture && <fieldset>
            <legend>Frame</legend>
            <div className={css.shapes}>{frames.map(size => <button type="button" key={size} aria-pressed={frame===size} onClick={() => setFrame(size)}>{size}</button>)}</div>
            {frame === "21:9" && <p>Starts at 16:9, then crops the top and bottom.</p>}
          </fieldset>}
          {error && <p role="alert" className="text-red-400">{error}</p>}
          <button disabled={!!picture?.uploading} type="submit">{picture?.uploading ? "Uploading…" : picture ? "Open in Edit" : "Open in Image"} <ArrowUpRight size={18}/></button>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
