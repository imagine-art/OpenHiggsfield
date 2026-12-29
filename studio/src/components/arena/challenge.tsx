"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowUpRight, Clapperboard, Download, Trophy } from "lucide-react";
import { useCreateProject } from "@/components/cinema/hooks";
import { RailStudy } from "@/components/launch/film-art";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHydrated } from "@/lib/api";
import { useKeptDraft } from "@/lib/kept-draft";
import { contestKey, entryLimit, playable, readEntries, review, type Entry } from "./records";
import css from "./challenge.module.css";

const tabs = ["Brief", "Rules", "Entries"] as const;
const steps = [
  ["Plan", "Choose your point of view. Set up a project in Cinema."],
  ["Shoot", "Show a place before the crossing, then again on the other side."],
  ["Enter", "Choose your finished clip, name it and add a one-line story."],
  ["Judge", "Watch each take, compare the strongest and pick a winner."],
];
const rules = [
  ["A crossing after dark", "Follow someone or something on a short journey at night. Show what changes when it arrives."],
  ["One to 180 seconds", "Use a playable MP4, MOV or WebM file you have permission to show. Choose a different file for each entry."],
  ["Pick a winner", "Look for a clear story, strong framing and a sense of movement. Shortlist the films you want to watch again. Choosing a new winner returns the previous one to the shortlist."],
  ["Local judging", "This is your own screening. There are no prizes, deadlines or public submissions. Entries and judging notes last in this browser tab. Download the report before you close it. Your Library files and Cinema projects are saved separately."],
];

function Project() {
  const [open, setOpen] = useState(false);
  const interactive = useHydrated();
  const router = useRouter();
  const create = useCreateProject();
  const [name, setName] = useState("Night crossing");
  const [story, setStory] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (create.isPending || !name.trim()) return;
    create.mutate({ name: name.trim(), description: story.trim() || null }, {
      onSuccess(project) { router.push("/cinema/" + project.id); },
    });
  };
  return <Dialog open={open} onOpenChange={v => { if (!create.isPending) { setOpen(v); create.reset(); } }}>
    <button className={css.primary} disabled={!interactive} onClick={() => setOpen(true)}><Clapperboard size={17}/> New Cinema project</button>
    <DialogContent>
      <DialogTitle>Plan your short film</DialogTitle>
      <DialogDescription>This creates a private project in Cinema. It won’t generate a shot or enter a film.</DialogDescription>
      <form className={css.form} onSubmit={submit}>
        <label>Project name<input required maxLength={80} value={name} onChange={e => setName(e.target.value)}/></label>
        <label>Description<textarea maxLength={140} rows={3} value={story} onChange={e => setStory(e.target.value)}/></label>
        {create.isError && <p role="alert">{create.error.message}</p>}
        <button className={css.primary} disabled={create.isPending || create.isSuccess || !name.trim()}>{create.isPending ? "Creating…" : "Create project"}</button>
      </form>
    </DialogContent>
  </Dialog>;
}

export function Challenge() {
  const interactive = useHydrated();
  const [tab, setTab] = useState<typeof tabs[number]>("Brief");
  const [rows, setRows] = useState<Entry[]>([]);
  const [source, choose] = useState<SlotValue | null>(null);
  const [duration, measure] = useState(0);
  const [title, name] = useState("");
  const [story, describe] = useState("");
  const [problem, reject] = useState("");
  const [removing, remove] = useState("");
  const [short, shortlist] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  useKeptDraft(contestKey, rows, readEntries, setRows, list => !list.length);
  const ready = source && playable(source.ref, "video") && !source.uploading;
  const visible = short ? rows.filter(item => item.status === "Shortlist" || item.status === "Winner") : rows;
  const report = rows.map(({ title, story, status, review, seconds }) => ({ title, story, status, review, seconds }));
  function enter(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !story.trim()) return reject("Give your film a title and a short description.");
    if (!source || !ready || !duration) return reject("Choose a playable clip from your Library or device.");
    if (rows.some(item => item.source === source.ref)) return reject("This film is already in the screening.");
    const next = readEntries([{ title, story, source: source.ref, seconds: duration, status: "Unseen", review: "" }, ...rows]);
    if (!next) return reject("Choose a film from 1 to 180 seconds long.");
    setRows(next);
    choose(null);
    measure(0);
    name("");
    describe("");
    reject("");
    shortlist(false);
  }
  return <div className={css.base}>
    <header>
      <Link href="/arena" aria-label="Back to rankings"><Trophy size={20}/></Link>
      <nav aria-label="Challenge">{tabs.map(key => <button key={key} disabled={!interactive} aria-pressed={key === tab} onClick={() => setTab(key)}>{key}</button>)}</nav>
      <Link href="/cinema">Cinema <ArrowUpRight size={15}/></Link>
    </header>
    <div role="main">
      {tab === "Brief" && <>
        <section className={css.hero}>
          <RailStudy hour={1}/>
          <div>
            <span>Private film challenge</span>
            <h1>Night<br/>crossing</h1>
            <p>One journey after dark. One to 180 seconds. Screen and judge your own films in this tab.</p>
            <div className={css.actions}>
              <Project/>
              <button disabled={!interactive} onClick={() => setTab("Rules")}>View rules</button>
            </div>
          </div>
        </section>
        <section className={css.section}>
          <h2>Your screening</h2>
          <ol className={css.steps}>{steps.map(([title, body], i) => <li key={title}>
            <span>0{i + 1}</span><h3>{title}</h3><p>{body}</p>
          </li>)}</ol>
          <button disabled={!interactive} className={css.primary} onClick={() => setTab("Entries")}>Enter a film <ArrowUpRight size={16}/></button>
        </section>
      </>}
      {tab === "Rules" && <section className={css.section}>
        <h1>Screening rules</h1>
        <div className={css.list}>{rules.map(([title, body]) => <article key={title}><h3>{title}</h3><p>{body}</p></article>)}</div>
        <button disabled={!interactive} className={css.primary} onClick={() => setTab("Entries")}>Enter a film <ArrowUpRight size={16}/></button>
      </section>}
      {tab === "Entries" && <section className={css.section}>
        <h1>Private entries</h1>
        <p>Keep up to {entryLimit} entries in this tab. Nothing goes to an external audience. Removing an entry leaves the clip in your Library.</p>
        <div className={css.submission}>
          <div>
            <MediaSlot kind="video" label="Film" size="lg" slotKey="contest-entry" value={source} onChange={file => {
              choose(file);
              measure(0);
              reject(file && !file.uploading && !playable(file.ref, "video") ? "Use an MP4, MOV or WebM clip from this studio." : "");
            }}/>
            {source && ready && <video key={source.ref} src={source.ref} controls playsInline preload="metadata" aria-label="Entry preview"
              onLoadedMetadata={event => measure(event.currentTarget.duration)}
              onError={() => { measure(0); reject("This clip couldn't be played. Choose a different file."); }}/>}
          </div>
          <form className={css.form} onSubmit={enter}>
            <label>Film title<input maxLength={80} value={title} onChange={e => name(e.target.value)}/></label>
            <label>One-line story<textarea maxLength={140} rows={3} value={story} onChange={e => describe(e.target.value)}/></label>
            {problem && <p role="alert">{problem}</p>}
            {rows.length >= entryLimit && <p role="alert">Remove an entry to make room.</p>}
            <button className={css.primary} disabled={!!source?.uploading || rows.length >= entryLimit}>Add to screening</button>
          </form>
        </div>
        <div className={css.actions}>
          <h2>Screening · {visible.length}</h2>
          <button aria-pressed={short} onClick={() => shortlist(!short)}>Shortlist only</button>
          {rows.length > 0 && <a download="screening.json" href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report, null, 2))}><Download size={16}/> Save report</a>}
        </div>
        {!visible.length && <p>{short ? "Shortlist a film to see it here." : "Your first entry will appear here."}</p>}
        <div className={css.entries}>
          {visible.map(row => <article key={row.source}>
            <video aria-label={row.title} src={row.source} controls playsInline preload="metadata"
              onError={() => setMissing(list => list.includes(row.source) ? list : [...list, row.source])}/>
            {missing.includes(row.source) && <p role="alert">This clip is no longer available. Remove this entry and choose another file.</p>}
            <h3>{row.title}</h3><p>{row.story} · {row.seconds.toFixed(1)} s</p>
            <div className={css.form}>
              <label>Decision<select value={row.status} onChange={e => setRows(review(rows, row.source, e.target.value as Entry["status"]))}>
                {["Unseen", "Shortlist", "Pass", "Winner"].map(status => <option key={status}>{status}</option>)}
              </select></label>
              <label>Judging notes<textarea maxLength={320} rows={3} value={row.review} onChange={e => setRows(rows.map(item => item === row ? { ...item, review: e.target.value } : item))}/></label>
            </div>
            {removing === row.source ? <div className={css.actions}>
              <button onClick={() => { setRows(rows.filter(item => item !== row)); remove(""); }}>Confirm removal</button>
              <button onClick={() => remove("")}>Keep film</button>
            </div> : <button onClick={() => remove(row.source)}>Remove entry</button>}
          </article>)}
        </div>
      </section>}
    </div>
  </div>;
}
