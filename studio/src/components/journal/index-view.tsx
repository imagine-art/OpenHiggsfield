"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { LaunchHeader } from "../launch/launch";
import { Scene } from "../launch/art";
import launch from "../launch/launch.module.css";
import { contents, topics, filterNotes } from "./notes";
import css from "./journal.module.css";

function Shelf() {
  const params=useSearchParams();
  const selected=params.get("topic") ?? "";
  const [topic,setTopic]=useState(topics.includes(selected)?selected:"");
  const [words,setWords]=useState("");
  const visible=filterNotes(contents,topic,words);
  return <section className={css.shelf} id="notes" aria-labelledby="notes-heading">
    <h2 id="notes-heading">Exercises</h2>
    <div className={css.filter}>
      <input type="search" aria-label="Search exercises" value={words} placeholder="Find an exercise" onChange={e=>setWords(e.target.value)}/>
      <select aria-label="Topic" value={topic} onChange={e=>setTopic(e.target.value)}>
        <option value="">All topics</option>
        {topics.map(t=><option key={t}>{t}</option>)}
      </select>
      {(topic||words)&&<button type="button" onClick={()=>{setWords("");setTopic("");}}><X size={14}/> Clear</button>}
    </div>
    <p role="status">{visible.length === 0 ? "No matches. Try another topic." : visible.length+" found"}</p>
    <div className={css.grid}>
      {visible.map(note=><Link key={note.slug} href={"/blog/"+note.slug} prefetch={false}>
        <span>{note.topic}</span><h3>{note.title}</h3><p>{note.why}</p>
      </Link>)}
    </div>
  </section>;
}

const picks=[0,3,7,14,28];
export function Journal() {
  const [index,show]=useState(0);
  const note=contents[picks[index]];
  return <div className={launch.page}>
    <LaunchHeader/>
    <div role="main" className={css.journal} data-reading="journal">
      <nav className={css.nav} aria-label="Journal"><Link href="/blog">Studio journal</Link>
        <Link href="#notes">Exercises</Link><Link href="/guides">Guides</Link><Link href="/academy">Academy</Link>
      </nav>
      <h1 className={css.headline}>Practical lessons in composition, timing and light</h1>
      <section aria-label="Featured exercises" className={css.feature}>
        <Link href={"/blog/"+note.slug} prefetch={false} aria-live="polite">
          <div className={css.art} style={{filter:"hue-rotate("+(index*58)+"deg)"}}>
            <Scene mode={index%2?"image":"video"} tag="journal"/>
          </div>
          <div className={css.description}><span>{note.topic}</span><h2>{note.title}</h2><p>{note.why}</p></div>
        </Link>
        <div className={css.pager}>
          <button type="button" aria-label="Previous exercise" onClick={()=>show((index+picks.length-1)%picks.length)}><ChevronLeft size={18}/></button>
          <span>{index+1} / {picks.length}</span>
          <button type="button" aria-label="Next exercise" onClick={()=>show((index+1)%picks.length)}><ChevronRight size={18}/></button>
        </div>
      </section>
      <Suspense fallback={<div id="notes">Loading exercises…</div>}><Shelf/></Suspense>
    </div>
  </div>;
}
