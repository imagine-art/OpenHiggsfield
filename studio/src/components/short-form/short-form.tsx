"use client";

import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Scene } from "@/components/launch/art";
import { LookMotif } from "@/components/shorts/look-motif";
import { useAskBeforeUpload } from "@/lib/api";
import { SHORTS, SHORTS_CATEGORIES, SHORTS_PRESETS } from "@/lib/catalog/shorts";
import { postFileWithProgress } from "@/lib/upload";
import { Brief } from "./brief";
import s from "./short-form.module.css";

type Route = "explainer-intro" | "faceless-studio" | "faceless-studio-intro" | "script-to-video" | "shorts-studio" | "shorts-studio-intro";
const channels = [
  ["Lessons", "How small changes in light affect a photograph"],
  ["History", "The people who first mapped the ocean floor"],
  ["Children", "A young otter explores a quiet tidal pool"],
  ["Stories", "Messages from an observatory above the clouds"],
] as const;
const presentations = [
  ["Making a gown by hand", "ex.couture-400-hours"],
  ["The colors of the sky", "ex.riviera-light"],
  ["Why scents change", "ex.perfume-notes"],
] as const;

function Art({ index, tag }: { index: number; tag: string }) {
  const modes = ["image", "video", "edit"] as const;
  return <div className={s.art} style={{ filter: "hue-rotate(" + (Math.floor(index / 3) * 47) + "deg)" }}>
    <Scene mode={modes[index % 3]} tag={"short" + tag + index} />
  </div>;
}

function Arrows({ choose }: { choose: (by: number) => void }) {
  return <div className={s.arrows}>
    <button type="button" onClick={() => choose(-1)} aria-label="Previous illustration"><ArrowLeft /></button>
    <button type="button" onClick={() => choose(1)} aria-label="Next illustration"><ArrowRight /></button>
  </div>;
}

function Channel({ intro }: { intro: boolean }) {
  const [index, setIndex] = useState(0);
  return <section className={intro ? s.channelIntro : s.channel}>
    <h1>{intro ? <>One look for a<br />whole video series</> : <>What will your<br />series explore?</>}</h1>
    {intro && <p>Choose a theme and tell us what the first episode should cover. Review the script and keep a consistent voice across episodes.</p>}
    <div className={s.example}>
      <Art index={index} tag="example" />
      <strong aria-live="polite">{channels[index][0]}</strong>
      <Arrows choose={(by) => setIndex((index + by + channels.length) % channels.length)} />
    </div>
    <div className={s.picks} role="group" aria-label="Channel theme">
      {channels.map(([label], i) => <button type="button" key={label} aria-pressed={index === i} onClick={() => setIndex(i)}>
        <Art index={i} tag="pick" /><span>{label}</span>
      </button>)}
    </div>
    <Brief index={index} placeholder={channels[index][1]} />
    <div className={s.links}>
      <Link href="/faceless">Open channels</Link><Link href="/script-to-video">Start with a script</Link>
      <Link href="/explainer">Make one video</Link>
    </div>
  </section>;
}

function Picker() {
  const [category, setCategory] = useState("All");
  const looks = SHORTS_PRESETS.filter((p) => category === "All" || p.category === category);
  return <>
    <div className={s.filters} role="group" aria-label="Filter looks">
      {["All", ...SHORTS_CATEGORIES].map((cat) => <button type="button" key={cat} onClick={() => setCategory(cat)} aria-pressed={category === cat}>{cat}</button>)}
    </div>
    <div className={s.cards}>
      {looks.map((look, i) =>
        <Link href={"/shorts?preset=" + look.id} prefetch={false} key={look.id}>
          <div className={s.picture}>
            <Art index={i % 12} tag={look.id} /><LookMotif id={look.id} hue={look.hue} />
          </div>
          <h3>{look.name}<ArrowUpRight size={17} /></h3>
          <p>{look.description}</p>
        </Link>)}
    </div>
  </>;
}

function ClipPicker() {
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const router = useRouter();
  const ask = useAskBeforeUpload({ hold: false });
  useEffect(() => () => active.current?.abort(), []);
  async function choose(file?: File) {
    if (!file || active.current || ask()) return;
    if (!file.size || file.size > SHORTS.maxBytes || !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
      return setError("Choose an MP4, MOV or WebM video of up to 200 MB.");
    }
    const task = new AbortController();
    active.current = task;
    setError("");
    setProgress(0);
    try {
      const asset = await postFileWithProgress(file, (value) => {
        if (!task.signal.aborted) setProgress(Math.round(value * 100));
      }, task.signal);
      if (!task.signal.aborted) router.push("/shorts?video=" + encodeURIComponent(asset.url));
    } catch (err) {
      if (!task.signal.aborted) setError(err instanceof Error ? err.message : "Please choose the clip again.");
    } finally {
      if (active.current === task) {
        active.current = null;
        setProgress(undefined);
      }
    }
  }
  return <>
    <div className={s.actions}>
      <input ref={input} type="file" hidden aria-label="Short video" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        void choose(file);
      }} />
      {progress === undefined ?
        <button type="button" onClick={() => { if (!ask()) input.current?.click(); }}><Upload size={16} /> Add a clip</button> :
        <button type="button" onClick={() => active.current?.abort()}><X size={16} /> Cancel {progress}%</button>}
      <Link href="/shorts?tab=history">Return to earlier short videos <ChevronRight size={16} /></Link>
    </div>
    {error && <p role="alert">{error}</p>}
  </>;
}

function Explain() {
  const [index, setIndex] = useState(0);
  const choose = (by: number) => setIndex((index + by + 9) % 9);
  return <>
    <section className={s.explain}>
      <Art index={index} tag="explain" />
      <h1>Make a film<br />that explains<br />your idea</h1>
      <p>Start with a question, notes or a document. Choose the look, check the narration and edit each scene.</p>
      <Link className={s.cta} href="/explainer">Start a film</Link>
      <Arrows choose={choose} />
      <div className={s.reel} role="group" aria-label="Background illustrations">
        {Array.from({ length: 9 }, (_, i) => <button key={i} aria-label={"Illustration " + (i + 1)} aria-pressed={index === i} onClick={() => setIndex(i)}>
          <Art index={i} tag="backdrop" />
        </button>)}
      </div>
    </section>
    <section className={s.story}>
      <h2>Try an illustrated<br />explanation</h2>
      <div className={s.templates}>
        {presentations.map(([name, slug], index) => <Link key={slug} href={"/explainer/start/" + slug}>
          <div><Art index={index + 3} tag="starter" /></div>{name}<ArrowUpRight size={18} />
        </Link>)}
      </div>
    </section>
  </>;
}

function Script() {
  return <>
    <section className={s.script}>
      <Art index={1} tag="script" />
      <h1>Script to <span>screen</span></h1>
      <p>Bring a finished script or a first draft. Choose a narrator, plan the scenes and review each line before rendering.</p>
      <a href="#adapt" className={s.cta}>Bring a script <ArrowRight size={18} /></a>
    </section>
    <section className={s.story} id="adapt">
      <h2>Keep every line<br />or adapt the story</h2>
      <p>To keep the wording, save the text below. In <Link href="/faceless">Channels</Link>, open More ways to start and choose Upload script. To turn the notes into a new script, use Explainer.</p>
      <Brief index={0} placeholder="Write or paste a script here" script />
      <div className={s.links}><Link href="/faceless">Open channels</Link><Link href="/editor">Edit a finished video</Link></div>
    </section>
  </>;
}

function Shorts({ intro }: { intro: boolean }) {
  return intro ? <>
    <section className={s.shortsIntro}>
      <Art index={4} tag="shorts" />
      <h1>Short clips</h1>
      <p>One shot, many looks. Cut your own clip and send it to the editor.</p>
      <div className={s.actions}><Link href="/shorts">Start</Link><a href="#looks">Browse looks</a></div>
    </section>
    <section className={s.story} id="looks"><h2>Pick a treatment</h2><Picker /></section>
  </> : <section className={s.shorts}>
    <h1>Short clips</h1>
    <p>Change the look of a video, or cut a moment for the editor.</p>
    <ClipPicker />
    <Picker />
  </section>;
}

export function ShortForm({ page }: { page: Route }) {
  return <div className={s.main}>
    {page === "explainer-intro" ? <Explain /> :
      page === "script-to-video" ? <Script /> :
        page === "shorts-studio" || page === "shorts-studio-intro" ? <Shorts intro={page === "shorts-studio-intro"} /> :
          <><Channel intro={page === "faceless-studio-intro"} />
            <section className={s.story}>
              <h2>From one idea to<br />your next episode</h2>
              <p>Make a channel to keep its narrator, illustration style and cast. Then choose a new topic or upload a script. Review scenes before rendering.</p>
              <div className={s.links}><Link href="/faceless">Channels</Link><Link href="/explainer-intro">Explain an idea</Link><Link href="/shorts-studio">Cut a short clip</Link></div>
            </section>
          </>}
    <footer className={s.links}>
      <Link href="/faceless-studio">Series</Link>
      <Link href="/shorts-studio-intro">Short clips</Link>
      <Link href="/script-to-video">Scripts</Link>
      <Link href="/explainer-intro">Explainers</Link>
      <Link href="/library">Library</Link>
    </footer>
  </div>;
}
