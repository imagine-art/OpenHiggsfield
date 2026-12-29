"use client";

import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import css from "./cast.module.css";

function Portrait({ variant }: { variant: number }) {
  return <svg viewBox="0 0 600 810" className={css.art} aria-hidden="true" style={{ filter: "hue-rotate(" + [0,38,-26][variant] + "deg)" }}>
    <defs>
      <linearGradient id={"coat"+variant} x2=".83" y2="1"><stop stopColor="#0b1928" /><stop offset="1" stopColor="#216594" /></linearGradient>
      <linearGradient id={"light"+variant} x2="1" y2=".45"><stop stopColor="#fbd9a9" /><stop offset=".62" stopColor="#dd7655" /><stop offset="1" stopColor="#af343c" /></linearGradient>
    </defs>
    <circle cx="305" cy="320" r="277" fill="#f79a71"/>
    <circle cx="305" cy="320" r="245" stroke="#ffd6a1" strokeWidth="2" fill="none"/>
    <path fill="#201e35" d="M114 245Q53 131 178 83Q257 1 374 49Q538 51 507 214Q577 314 497 403Q620 581 450 627L286 625L157 405Z"/>
    <path fill="#a4463b" d="M219 366L331 252L380 425L503 552L205 589Q295 465 219 366Z"/>
    <path fill={"url(#light"+variant+")"} d="M154 163Q77 252 140 290L89 352Q83 364 138 374L141 399L133 423Q134 468 171 472Q296 465 353 319C436 299 404 202 345 262L269 118Z"/>
    <path fill="#fbcea6" d="M140 290L89 352L122 353L165 323L148 288Z"/>
    <path fill="#542536" d="M121 258Q175 211 227 264Q171 241 121 258M129 288Q172 257 204 289Q165 279 135 295Z"/>
    <path fill="#fff6dc" d="M138 292Q170 273 197 291Q161 317 138 292"/>
    <ellipse cx="156" cy="292" rx="11" ry="13" fill="#15182b"/><circle cx="160" cy="287" r="3" fill="white"/>
    <path fill="#b32646" d="M135 398L157 393Q175 402 211 386Q180 430 134 415L151 406Z"/>
    <path fill="#792541" d="M137 404Q172 404 209 388L171 406Z"/>
    <path fill="#211f36" d="M106 210Q154 26 304 65Q405 104 383 232L339 292Q354 185 245 141Q233 214 106 210Z"/>
    <path d="M116 193Q172 170 230 106M128 167Q176 131 188 104M258 107Q348 156 368 216M367 100Q430 178 411 312M405 110Q529 235 441 433" stroke="#bb6b63" strokeWidth="3" fill="none"/>
    <circle cx="352" cy="339" r="12" fill="#ffe387"/><ellipse cx="360" cy="377" rx="23" ry="39" stroke="#ffe387" strokeWidth="6" fill="none"/>
    <path fill={"url(#coat"+variant+")"} d="M38 810Q34 560 192 532L338 480L392 406Q562 450 626 750L624 810Z"/>
    <path d="M83 805L189 566L367 470L201 680L281 663L218 810M379 476L420 518L563 811" stroke="#7abdd2" strokeWidth="3" fill="none"/>
    <path d="M188 529L410 390L390 437L177 579Z" fill="#e7d7b2"/>
  </svg>;
}

const paths = [
  ["/influencer", "Design a character", "Start with an idea or a reference you have permission to use. Pick the silhouette and styling, then lock the traits you want to keep."],
  ["/character-sheet", "Plan a set of angles", "Describe the views you need. Keep a front view and profile together for later shots."],
  ["/fashion-factory", "Plan a wardrobe shoot", "Pick a saved character, try a garment and review the base image before starting a complete set."],
] as const;

export function Cast() {
  const [selected, choose] = useState(0);
  const [href,title,detail] = paths[selected];
  return <>
    <section className={css.cover}>
      <Portrait variant={0} />
      <h1>Digital cast</h1>
      <p>Create a fictional character for a series of images. Set a look, choose a wardrobe and keep the details you want to see again when you change the scene.</p>
      <Link className={css.start} href="/influencer" prefetch={false}>Create a character <ArrowRight size={18} /></Link>
      <a className={css.more} href="#directions">Explore tools <ChevronDown size={16} /></a>
    </section>
    <section className={css.options} id="directions" aria-label="Character tools">
      <article aria-live="polite">
        <small>{selected + 1} / {paths.length}</small>
        <h2>{title}</h2><p>{detail}</p>
        <Link href={href} prefetch={false}>Open studio <ArrowRight size={17} /></Link>
      </article>
      <div>
        <button aria-label="Previous tool" onClick={() => choose((selected + paths.length - 1) % paths.length)}><ArrowLeft /></button>
        <button aria-label="Next tool" onClick={() => choose((selected + 1) % paths.length)}><ArrowRight /></button>
      </div>
    </section>
  </>;
}
