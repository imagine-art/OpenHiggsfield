import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { Scene } from "../launch/art";
import { LaunchHeader } from "../launch/launch";
import launch from "../launch/launch.module.css";
import { notes, type Note } from "./notes";
import css from "./journal.module.css";

export function Reader({note}: {note:Note}) {
  const position=notes.indexOf(note);
  const mode=note.topic==="Video" || note.topic==="Cinema" || note.topic==="Motion" ? "video" : note.topic==="Edit" ? "edit" : "image";
  const related=notes.filter(n=>n.topic===note.topic && n!==note);
  const sequence=related.length>0 ? related : notes;
  const next=sequence.find(n=>notes.indexOf(n)>position) ?? sequence[0];
  const style={"--desktop":note.desktop+"px","--mobile":note.mobile+"px","--tint":(position*47%360)+"deg"} as CSSProperties;
  return <div className={launch.page}>
    <LaunchHeader/>
    <div className={css.journal} role="main" data-reading={note.slug} style={style}>
      <nav aria-label="Journal" className={css.trail}>
        <Link href="/">Home</Link><ChevronRight size={14}/>
        <Link href="/blog">Journal</Link><ChevronRight size={14}/>
        <Link href={"/blog?topic="+note.topic+"#notes"}>{note.topic}</Link>
      </nav>
      <article className={css.article}>
        <p className={css.topic}>{note.topic} · Exercise {position+1}</p>
        <h1>{note.title}</h1>
        <figure className={css.cover}><Scene tag="cover" mode={mode}/></figure>
        <div className={css.body}>
          <p>{note.why}</p>
          <h2>Try it in the studio</h2>
          <p>{note.steps}</p>
          <Link className={css.action} prefetch={false} href={note.href}>Open the tool <ArrowUpRight size={16}/></Link>
          <h2>Review your work</h2>
          <p>{note.review}</p>
          <Link className={css.next} prefetch={false} href={"/blog/"+next.slug}>Next exercise <strong>{next.title}</strong></Link>
        </div>
      </article>
    </div>
  </div>;
}
