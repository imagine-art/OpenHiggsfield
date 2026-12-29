"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play, Search } from "lucide-react";
import { BRIEF_KEY, BRIEF_LENGTH, briefPath, readBrief } from "@/components/marketing/brief";
import { TemplatePreview } from "@/components/marketing/template-preview";
import { useStorageClaimed } from "@/components/storage-claim";
import { useHydrated, useIsOwner } from "@/lib/api";
import { isCodeTemplate } from "@/lib/catalog/marketing";
import { readKept, saveKept } from "@/lib/kept-draft";
import { approaches, campaignHref, campaignTemplate, galleryItems, posters, reels, stories, type Approach } from "./film-campaign-data";
import css from "./film-campaign.module.css";

type Mode = "ads" | "commercial" | "drama" | "studio" | "product";
const paths = [
  ["/ads", "Brand studio", "Build a kit with your product, colors and fonts."],
  ["/marketing/campaign", "Local campaign", "Assemble a product card and export a five-second MP4."],
  ["/marketing/click-to-ad", "Product link", "Review the details of one product and plan a vertical spot."],
  ["/marketing-studio", "Template gallery", "Choose a still layout or moving title for your brief."],
] as const;
function Poster({ id }: { id: string }) {
  const t = campaignTemplate(id);
  return <TemplatePreview look={t.look} video id={"intro-" + t.id}/>;
}

function Gallery() {
  const [group, select] = useState<Approach>("all");
  const [text, search] = useState("");
  const [expanded, expand] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const active = group !== "all" || !!text.trim();
  const owner = useIsOwner();
  const list = galleryItems(group, text, owner);
  const ready = useHydrated();
  return <section className={css.gallery}>
    <h1>Commercial films</h1>
    <h2>Pick a direction for a product launch, a short spot or a moving title.</h2>
    <button className={css.filterToggle} type="button" ref={toggle} aria-controls="film-search" aria-label="Search and filters"
      aria-expanded={expanded} data-active={active} onClick={() => expand(value => !value)}>
      <Search size={18}/>
    </button>
    <div id="film-search" className={css.filters} data-expanded={expanded} onKeyDown={e => {
      if (e.key === "Escape" && expanded && toggle.current?.offsetParent) {
        expand(false);
        toggle.current.focus();
      }
    }}>
      <div role="group" aria-label="Creative approach">
        {approaches.map(row => <button key={row.id} disabled={!ready} aria-pressed={group===row.id} onClick={() => select(row.id)}>{row.title}</button>)}
      </div>
      <label><Search size={15}/><input type="search" value={text} onChange={e => search(e.target.value)} aria-label="Find a style" placeholder="Find a style" maxLength={90}/></label>
    </div>
    {!list.length ? <div className={css.empty}><p>No films match that filter.</p><button onClick={() => { search(""); select("all"); }}>Clear filters</button></div> :
    <div className={css.tiles}>{list.map(t =>
      <Link key={t.id} href={"/marketing?" + new URLSearchParams({ template: t.id })} prefetch={false} aria-label={"Open " + t.name}>
        <TemplatePreview id={"catalog-" + t.id} look={t.look} video/>
        <span>{t.name} <ArrowUpRight size={16}/></span>
        {isCodeTemplate(t) && <small>Local motion</small>}
      </Link>)}</div>}
  </section>;
}

function Drama() {
  const router = useRouter();
  const [index, select] = useState(0);
  const [beat, setBeat] = useState(0);
  const [playing, play] = useState(false);
  const [draft, write] = useState<string>(stories[0].beats.join(" "));
  const [error, fail] = useState("");
  const ready = useHydrated();
  const owner = useIsOwner();
  const claimed = useStorageClaimed();
  const story = stories[index]!;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setBeat(i => (i+1)%3), 2100);
    return () => window.clearInterval(timer);
  }, [playing]);
  function open() {
    const brief = { created: Date.now(), template: story.template, prompt: draft.trim(), photo: "" };
    if (!brief.prompt) return fail("Describe the three moments in your spot first.");
    if (!claimed) return fail("Wait for your studio to finish opening, then try again.");
    saveKept(BRIEF_KEY, brief);
    if (!readKept(BRIEF_KEY, v => readBrief(v, brief.template, String(brief.created), owner, Date.now()))) {
      return fail("Your browser couldn’t keep the script. Allow tab storage or use the template link below.");
    }
    router.push(briefPath(brief));
  }
  return <>
    <section className={css.drama}>
      <div className={css.stage}>
        <div className={css.screen} data-beat={beat}>
          <Poster id={story.template}/>
          <p>{story.beats[beat]}</p>
        </div>
        {stories.map((s,i) => <button key={s.title} disabled={!ready} aria-label={s.title} aria-pressed={index===i} onClick={() => {
          select(i); setBeat(0); play(false); write(s.beats.join(" ")); fail("");
        }}><Poster id={s.template}/></button>)}
        <button className={css.play} disabled={!ready} aria-label={playing ? "Pause storyboard" : "Play storyboard"} onClick={() => play(!playing)}>
          {playing ? <Pause size={17}/> : <Play size={17}/>}
        </button>
      </div>
      <h1>Three beats, one ad</h1>
      <p>{story.title} · Illustrated storyboard</p>
      <a className={css.action} href="#script">Edit this story <ArrowDown size={16}/></a>
    </section>
    <section id="script" className={css.script}>
      <h2>{story.title}</h2>
      <div role="group" aria-label="Story beats">{story.beats.map((line, i) =>
        <button key={line} aria-pressed={i===beat} onClick={() => { setBeat(i); play(false); }}><small>0{i+1}</small>{line}</button>)}</div>
      {owner ? <>
        <label>Script for the editor<textarea value={draft} maxLength={BRIEF_LENGTH} rows={3} onChange={e => { write(e.target.value); fail(""); }}/></label>
        {error && <p role="alert">{error}</p>}
        <button className={css.action} onClick={open}>Open script in Marketing <ArrowUpRight size={17}/></button>
      </> : <p>Use the owner workspace to transfer a custom script. You can still browse the template.</p>}
      <Link className={css.plain} href={campaignHref(story.template)}>View the original template</Link>
    </section>
  </>;
}

function Reels({ postersOnly }: { postersOnly: boolean }) {
  const [current, select] = useState(0);
  const ready = useHydrated();
  const list = postersOnly ? posters : reels;
  return <div className={css.collection} data-posters={postersOnly} role="group" aria-roledescription="carousel" aria-label="Featured templates">
    <div className={css.deck}>
      {list.map((id,i) => {
        const offset = (i - current + 7) % 5 - 2;
        return <Link key={id} href={campaignHref(id)} aria-label={"Open " + campaignTemplate(id).name} data-offset={offset} tabIndex={offset === 0 ? 0 : -1}>
          <Poster id={id}/>
        </Link>;
      })}
    </div>
    <div className={css.controls}>
      <button disabled={!ready} onClick={() => select((current+list.length-1)%list.length)} aria-label="Previous layout"><ArrowLeft size={17}/></button>
      <Link href={campaignHref(list[current]!)}>{campaignTemplate(list[current]!).name} <ArrowUpRight size={15}/></Link>
      <button disabled={!ready} onClick={() => select((current+1)%list.length)} aria-label="Next layout"><ArrowRight size={17}/></button>
    </div>
  </div>;
}

function Intro({ mode }: { mode: "studio" | "ads" | "product" }) {
  if (mode === "ads") return <section className={css.ads}>
    <h1>Your brand in focus</h1>
    <p>Keep your products, colors and copy together. Turn one idea into a family of ads.</p>
    <Reels postersOnly/>
    <Link className={css.action} href="/ads">Open brand studio <ArrowUpRight size={19}/></Link>
    <a className={css.next} href="#tools">Explore the tools <ArrowDown size={14}/></a>
  </section>;
  if (mode === "studio") return <section className={css.marketing}>
    <h1>Marketing studio</h1>
    <p>Give your next launch a still, a moving title and a short product film. Start with a layout you can edit.</p>
    <Link className={css.action} href="/marketing-studio">Choose a template <ArrowUpRight size={18}/></Link>
    <Reels postersOnly={false}/>
  </section>;
  return <section className={css.product}>
    <div aria-hidden="true" className={css.fan}>{reels.map(id => <div key={id}><Poster id={id}/></div>)}</div>
    <div>
      <h1>Link to a film</h1>
      <p>Start with a product page. Review the pictures and selling points, choose a style and prepare a vertical video.</p>
      <Link className={css.action} href="/marketing/click-to-ad">Add a product link <ArrowUpRight size={17}/></Link>
    </div>
  </section>;
}
export function CampaignIntro({ mode }: { mode: Mode }) {
  return <div role="main" className={css.main}>
    {mode === "commercial" ? <Gallery/> : mode === "drama" ? <Drama/> : <Intro mode={mode}/>}
    <section className={css.tools} id="tools">
      <h2>Build your campaign</h2>
      <div>{paths.map(([path, title, copy]) => <Link key={path} href={path}>
        <strong>{title}<ArrowUpRight size={18}/></strong>{copy}
      </Link>)}</div>
      <details><summary>How do I use my own pictures?</summary>
        <p>Open a layout and choose the product tile. Add a picture from your device or select a Library upload. In the brand studio you can also save a product to reuse across projects.</p>
      </details>
      <details><summary>Which steps use a model?</summary>
        <p>Local motion and the campaign exporter draw in your browser. Other templates use the selected image or video engine. Check model setup, the destination and any cost before you start. Importing a link asks this server to read the public product page.</p>
      </details>
    </section>
  </div>;
}
