"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Download, Link2, Pause, Play, X } from "lucide-react";
import { WorkArt } from "@/components/community/artwork";
import { useStorageClaimed } from "@/components/storage-claim";
import { useStoredList } from "@/components/studio/stored-list";
import { copyText } from "@/lib/clipboard";
import { recreateHref } from "@/lib/share";
import { collections, creatorPath, guidePath, lessons, related, workFor, workPath, type Collection, type CreatorPage, type Lesson } from "./catalog";
import s from "./screen.module.css";
import { saveDrawing } from "./drawing";

function useMarks() {
  const ready = useStorageClaimed();
  const [ids, change] = useStoredList("fuobe.studioMemory.creatorProfiles");
  function toggle(id: string) {
    if (ready) change((prev) => prev.includes(id) ? prev.filter((k) => k !== id) : [...prev, id]);
  }
  return { toggle, ready, marked: (id: string) => ready && ids.includes(id) };
}

function Mark({ id, label, active }: { id: string; label: string; active: string }) {
  const { marked, ready, toggle } = useMarks();
  return <button type="button" disabled={!ready} onClick={() => toggle(id)} aria-pressed={marked(id)} title="Keep this choice in this browser">
    <Bookmark size={15} />{marked(id) ? active : label}
  </button>;
}

function CopyLink() {
  const [message, set] = useState("");
  return <button type="button" onClick={async () => {
    const ok = await copyText(window.location.origin + window.location.pathname);
    set(ok ? "Copied" : "Copy the address above");
  }}><Link2 size={15} /><span aria-live="polite">{message || "Copy link"}</span></button>;
}

function Art({ item, playing = false }: { item: Collection; playing?: boolean }) {
  return <div className={s.art} style={{ filter: "hue-rotate(" + item.tint + "deg)" }}>
    <WorkArt project={workFor(item)} animate={playing} />
  </div>;
}

function Cover({ item, type }: { item: Collection; type: "profile" | "project" }) {
  const profile = type === "profile";
  return <Link className={s.cover} href={profile ? creatorPath(item) : workPath(item)} prefetch={false}>
    <Art item={item} /><strong>{profile ? item.name : item.work}</strong>
  </Link>;
}

function Related({ items }: { items: Lesson[] }) {
  return <div className={s.links}>
    {items.map((g) => <Link key={g.id} href={guidePath(g)} prefetch={false}>
      <span>{g.lines.join(" ")}</span><ArrowUpRight size={17} />
    </Link>)}
  </div>;
}

function Directory() {
  const [term, set] = useState("");
  const [filter, choose] = useState("All collections");
  const { marked } = useMarks();
  const query = term.trim().toLowerCase();
  const visible = collections.filter((item) => {
    const match = [item.name, item.work, item.intro].join(" ").toLowerCase().includes(query);
    if (!match) return false;
    if (filter === "Following") return marked(creatorPath(item));
    if (filter === "Saved projects") return marked(workPath(item));
    return true;
  });
  const reading = lessons.filter((g) => marked(guidePath(g)) && g.lines.join(" ").toLowerCase().includes(query));
  const saved = filter === "Saved guides";
  return <div className={s.index}>
    <h1>Studio collections</h1>
    <p>Explore original drawings, motion studies and practical guides. Your follows and saves stay in this browser.</p>
    <input type="search" value={term} placeholder="Search by collection or subject" aria-label="Search collections" onChange={(e) => set(e.target.value)} />
    <div className={s.row} role="group" aria-label="Browse">
      {["All collections", "Following", "Saved projects", "Saved guides"].map((tab) =>
        <button type="button" key={tab} onClick={() => choose(tab)} aria-pressed={tab === filter}>{tab}</button>)}
    </div>
    {(saved ? reading.length : visible.length) === 0 && <p role="status">No matches. Choose All collections or try a different word.</p>}
    {saved ? <Related items={reading} /> : <div className={s.grid}>
      {visible.map((item) => <Cover key={item.id} item={item} type={filter === "Saved projects" ? "project" : "profile"} />)}
    </div>}
    <h2>More from the studio</h2>
    <div className={s.row}>
      <Link href="/community">Community</Link><Link href="/ai-avatar-generator">Avatar maker</Link>
      <Link href="/talents-intro">Cast guide</Link><Link href="/soul-intro">Portraits</Link>
    </div>
  </div>;
}

function Profile({ item }: { item: Collection }) {
  const [tab, choose] = useState("Overview");
  const relatedGuides = related(item);
  const index = collections.findIndex((c) => c.id === item.id);
  const features = [item, collections[(index + 1) % collections.length], collections[(index + 2) % collections.length]];
  const tools = [item.action, "Design a character", item.tool === "/editor" ? "Review video tools" : "Edit a sequence", "Open Library"];
  const counts = [[features.length, "Projects"], [relatedGuides.length, "Guides"], [tools.length, "Tools"], [features.filter((c) => workFor(c).kind === "video").length, "Motion"]];
  return <div className={s.profile}>
    <aside className={s.panel}>
      <div className={s.photo}><Art item={item} /></div>
      <h1>{item.name}</h1>
      <p>Studio collection</p>
      <dl>{counts.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className={s.row}>
        <Mark id={creatorPath(item)} label="Follow" active="Following" />
        <CopyLink />
      </div>
      <p>{item.intro}</p>
      <Link className={s.all} href="/creators"><ArrowLeft size={15} /> All collections</Link>
    </aside>
    <div className={s.gallery}>
      <div className={s.banner}><Art item={item} /><Link href="/creators"><ArrowLeft size={16} /> All collections</Link></div>
      <div className={s.tabs} role="group" aria-label="Collection sections">
        {["Overview", "Projects", "Guides", "Tools"].map((t) =>
          <button type="button" key={t} aria-pressed={t === tab} onClick={() => choose(t)}>{t}</button>)}
      </div>
      {(tab === "Overview" || tab === "Projects") && <section>
        <h2>Featured projects</h2>
        <div className={s.rail}>{features.map((c) => <Cover key={c.id} item={c} type="project" />)}</div>
      </section>}
      {(tab === "Overview" || tab === "Guides") && <section>
        <h2>Reading list</h2>
        <Related items={relatedGuides} />
      </section>}
      {(tab === "Overview" || tab === "Tools") && <section>
        <h2>Tools for this collection</h2>
        <div className={s.links}>{[item.tool, "/character", item.tool === "/editor" ? "/video-tools" : "/editor", "/library"].map((href, i) =>
          <Link href={href} key={i} prefetch={false}><span>{tools[i]}</span><ArrowUpRight size={18} /></Link>)}</div>
      </section>}
    </div>
  </div>;
}

function Reader({ item, lesson }: { item: Collection; lesson: Lesson }) {
  const { ready, marked, toggle } = useMarks();
  const path = guidePath(lesson);
  const done = lesson.steps.filter((_, i) => marked(path + "#" + i)).length;
  const next = lessons[(lessons.findIndex((g) => g.id === lesson.id) + 1) % lessons.length];
  const pair = lesson.lines.length > 4 && lesson.lines.length < 6 ? 3 : 2;
  const hero = <div className={s.feature}><Art item={item} /></div>;
  const toolbox = <section className={s.toolbox}>
    <h2>Try this study</h2>
    <div className={s.row}>
      <Link href={lesson.route} prefetch={false}>{lesson.action} <ArrowUpRight size={16} /></Link>
      <Link href={workPath(item)}>View project</Link>
    </div>
    <p>{lesson.summary}</p>
    <p role="status">{done} of {lesson.steps.length} steps complete</p>
    <progress value={done} max={lesson.steps.length} aria-label="Guide progress" />
  </section>;
  return <div className={s.reader}>
    <article>
      <div className={s.bar}>
        <Link href={creatorPath(item)}><ArrowLeft size={16} /> {item.name}</Link>
        <Link href="/creators" aria-label="Close guide"><X size={19} /></Link>
      </div>
      <h1>{lesson.lines.map((line, i) => <span key={i} data-start={i === pair || (lesson.lines.length === 6 && i === 4) || undefined}>{i ? " " : ""}{line}</span>)}</h1>
      <div className={s.byline}>
        <span>Studio guide · 3 steps</span>
        <div className={s.row}><Mark id={path} label="Save guide" active="Saved guide" /><CopyLink /></div>
      </div>
      {hero}
      <div className={s.mobile}>{toolbox}</div>
      {lesson.steps.map((step, i) => <section className={s.step} key={i}>
        <h2>{lesson.headings[i]}</h2>
        <p>{step}</p>
        <label><input type="checkbox" disabled={!ready} checked={marked(path + "#" + i)} onChange={() => toggle(path + "#" + i)} /> Step {i + 1} complete</label>
      </section>)}
      <Link href={guidePath(next)} className={s.next}>Next guide <ArrowRight size={16} /></Link>
    </article>
    <aside>
      {toolbox}
      <h2>Keep reading</h2>
      <Related items={lessons.filter((g) => g.id !== lesson.id).slice(0, 4)} />
    </aside>
  </div>;
}

function Project({ item }: { item: Collection }) {
  const [play, set] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const [prompt, edit] = useState(item.prompt);
  const { kind } = workFor(item);
  const motion = kind === "video";
  const href = recreateHref({ kind, op: motion ? "t2v" : "t2i" }, prompt);
  return <div className={s.project}>
    <Link href={creatorPath(item)} className={s.back}><ArrowLeft size={16} /> Back to collection</Link>
    <div className={s.columns}>
      <div>
        <div className={s.picture} ref={paper}>
          <Art item={item} playing={motion && play} />
          {motion && <button type="button" onClick={() => set(!play)} aria-pressed={play}>
            {play ? <><Pause size={17} /> Pause motion</> : <><Play size={17} /> Play motion</>}
          </button>}
        </div>
        <div className={s.content}>
          <h1>{item.work}</h1>
          <div className={s.row}>
            <Mark id={workPath(item)} label="Save project" active="Saved project" />
            <CopyLink />
            <button type="button" onClick={() => {
              const svg = paper.current?.querySelector("svg");
              if (svg) saveDrawing(svg, item.id, 1200, 700, item.tint);
            }}><Download size={15} /> Save drawing</button>
          </div>
          <Link className={s.author} href={creatorPath(item)}>{item.name} <ArrowUpRight size={16} /></Link>
          <p>{item.intro} Choose another subject or change the lighting for your own interpretation.</p>
          <label>Starting prompt<textarea rows={4} maxLength={500} value={prompt} onChange={(e) => edit(e.target.value)} /></label>
          <div className={s.row}>
            {href ? <Link href={href} prefetch={false}>Review in {motion ? "Video" : "Image"} <ArrowUpRight size={16} /></Link> : <span>Enter a prompt to continue.</span>}
            <button type="button" onClick={() => edit(item.prompt)}>Restore original</button>
          </div>
          <p>Review the words and the model before you generate anything. Saving the drawing gives you a still SVG.</p>
        </div>
      </div>
      <aside>
        <h2>Explore this collection</h2>
        <Related items={related(item)} />
        <Link href={item.tool}>{item.action} <ArrowUpRight size={16} /></Link>
      </aside>
    </div>
  </div>;
}

export function CreatorScreen({ page }: { page: CreatorPage }) {
  return <div className={s.root}>
    {page.type === "index" && <Directory />}
    {page.type === "profile" && <Profile item={page.collection} />}
    {page.type === "guide" && <Reader item={page.collection} lesson={page.lesson} />}
    {page.type === "project" && <Project item={page.collection} />}
  </div>;
}
