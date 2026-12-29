"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import { stories, type SeriesExample } from "./series";
import css from "./series.module.css";

const pages = {
  worlds: { title: "A door to another world", index: 0, intro: "Take an ordinary place and change one rule. Sketch what happens next." },
  ink: { title: "Ink and panels", index: 2, intro: "Pace a visual story through lines, shadows and the spaces between frames." },
  original: { title: "Studio stories", index: 3, intro: "Original episode outlines to read, edit and turn into a storyboard." },
  drama: { title: "Short drama", index: 1, intro: "Meet two characters at a turning point. Decide who makes the next move." },
  shorts: { title: "A scene in three shots", index: 1, intro: "Give a short film an opening, a choice and a final image." },
};

const edit = (entry: SeriesExample) => "/anime-studio?example=" + entry.slug;

function Reader({ episode }: { episode: SeriesExample }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (index === episode.scenes.length - 1) setPlaying(false);
      else setIndex(index + 1);
    }, 5200);
    return () => clearTimeout(timer);
  }, [playing, index, episode]);
  return <div className={css.reader}>
    <div className={css.slide} style={{ backgroundImage: "linear-gradient(transparent,#101112df 70%),url(/brand/art/" + [episode.art, "audio", "effects"][index] + ".svg)" }}>
      <small>Scene {index + 1} of {episode.scenes.length}</small>
      <p aria-live="polite">{episode.scenes[index]}</p>
    </div>
    <div className={css.row}>
      <button onClick={() => { if (!playing && index === episode.scenes.length - 1) setIndex(0); setPlaying(!playing); }}>
        {playing ? <><Pause size={15}/> Pause</> : <><Play size={15}/> Play outline</>}
      </button>
      {episode.scenes.map((_, i) => <button key={i} aria-label={"Show scene " + (i+1)} aria-pressed={i === index} onClick={() => { setPlaying(false); setIndex(i); }}>{i+1}</button>)}
    </div>
    <Link href={edit(episode)}>Edit this episode <ArrowRight size={16}/></Link>
  </div>;
}

export function SeriesLibrary({ view }: { view: keyof typeof pages }) {
  const page = pages[view];
  const featured = stories[page.index];
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState(featured);
  const results = stories.filter(e => [e.title, e.style, e.description, e.aspect].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className={css.library} data-view={view}>
    {view === "original" && <nav aria-label="Series categories">
      <Link href="/original-series" aria-current="page">Library</Link>
      <Link href="/short-drama">Drama</Link>
      <Link href="/isekai-intro">Fantasy</Link>
      <Link href="/mangaka-intro">Comics</Link>
    </nav>}
    <section className={css.hero} style={{ backgroundImage: "linear-gradient(transparent,#101112cc 62%,#101112),url(/brand/art/" + featured.art + ".svg)" }}>
      <h1>{page.title}</h1>
      <p>{page.intro}</p>
      <div className={css.row}>
        <Link className={css.primary} href={edit(featured)}>Start an episode</Link>
        <a href="#stories">Browse stories</a>
      </div>
    </section>
    <section className={css.collection} id="stories">
      <header>
        <h2>Choose a story</h2>
        <input type="search" value={query} aria-label="Search stories" placeholder="Search stories" onChange={e => setQuery(e.target.value)}/>
      </header>
      <div className={css.shelf}>
        <div className={css.stories}>
          {!results.length && <p role="status">No matching stories. <button onClick={() => setQuery("")}>Clear search</button></p>}
          {results.map(item => <button key={item.slug} aria-pressed={selection.slug === item.slug} onClick={() => {
            setSelection(item);
            document.getElementById("read-outline")?.scrollIntoView({ block: "nearest" });
          }}>
            <span aria-hidden style={{ backgroundImage: "url(/brand/art/" + item.art + ".svg)" }}/>
            <span><strong>{item.title}</strong>{item.description}</span>
          </button>)}
        </div>
        <div id="read-outline">
          <h2>{selection.title}</h2>
          <Reader key={selection.slug} episode={selection}/>
        </div>
      </div>
      <div className={css.row}>
        <Link href="/anime-studio">Open my draft</Link>
        <Link href="/community">Community work</Link>
        <Link href="/storyboard">Storyboard</Link>
      </div>
    </section>
  </div>;
}
