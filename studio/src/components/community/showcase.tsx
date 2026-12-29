import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { creatorPath, projectPath, type Project } from "@/lib/community";
import { creatorGroups, studies } from "@/lib/community-guide";
import { WorkArt } from "./artwork";

export const lightButton = "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-black transition hover:bg-emerald-200";
export const darkButton = "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-white/8 px-3 text-sm text-white transition hover:bg-white/16";

export function Avatar({ project }: { project: Project }) {
  return <span className="block size-8 shrink-0 overflow-hidden rounded-full ring-1 ring-white/30"><WorkArt project={project}/></span>;
}

function Showcase() {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(true);
  const touch = useRef(0);
  const p = studies[slide];
  const previous = (slide + 2) % 3;
  const next = (slide + 1) % 3;
  return (
    <section aria-label="Project spotlight" className="-mx-4 overflow-hidden sm:mx-0">
      <div className="relative flex h-[clamp(400px,56dvh,532px)] justify-center sm:h-[clamp(480px,42vw,596px)]"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          const delta = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(delta) > 60) setSlide(delta > 0 ? previous : next);
        }}>
        {([previous, next]).map((other, i) => <button key={other} aria-label={i ? "Next spotlight" : "Previous spotlight"} onClick={() => setSlide(other)}
          className={"group absolute top-[7%] hidden h-[86%] w-[14%] overflow-hidden rounded-2xl opacity-55 transition hover:opacity-90 sm:block " + (i ? "right-0" : "left-0")}>
          <WorkArt project={studies[other]}/>
          <span className={"absolute inset-0 from-black via-black/50 to-black/20 " + (i ? "bg-linear-to-l" : "bg-linear-to-r")}/>
          {i ? <ChevronRight className="absolute top-1/2 right-1/3 size-7"/> : <ChevronLeft className="absolute top-1/2 left-1/3 size-7"/>}
        </button>)}
        <div className="relative size-full overflow-hidden rounded-[22px] sm:w-[70%]" key={p.id}>
          <WorkArt project={p} animate={!paused}/>
          <div aria-hidden className="absolute inset-0 bg-linear-to-t from-black/95 via-transparent to-black/25"/>
          <span className="absolute inset-x-0 top-[7%] text-center text-xs font-bold tracking-[.24em] text-white uppercase drop-shadow-lg">Studio selection</span>
          {p.kind === "video" && <button aria-label={paused ? "Play study" : "Pause study"} onClick={() => setPaused(!paused)}
            className="absolute top-4 right-4 grid size-9 place-items-center rounded-full bg-black/40 hover:bg-black/80">
            {paused ? <Play className="size-4"/> : <Pause className="size-4"/>}
          </button>}
          <div className="absolute inset-x-0 bottom-5 flex flex-col items-center px-3 text-center sm:bottom-[11%]" aria-live="polite">
            <h2 className="text-[32px]/[34px] font-semibold tracking-tight">{p.title}</h2>
            <p className="mt-3 hidden max-w-[435px] text-base/6 text-white/85 sm:block">{p.description}</p>
            <div className="mt-4 flex items-center justify-center gap-4 sm:mt-6 sm:gap-6">
              <Link href={projectPath(p)} className={lightButton}><ArrowUpRight className="size-4"/>Open project</Link>
              <Link href={creatorPath(p)} className="flex items-center gap-2 text-left text-sm hover:underline">
                <Avatar project={p}/><span><small className="block text-white/70">By</small>{p.creator}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-5 flex items-center justify-center gap-2">
        {studies.slice(0, 3).map((item, i) => <button key={item.id} onClick={() => setSlide(i)} aria-label={"Spotlight " + item.title} aria-pressed={i === slide}
          className="flex h-9 items-center gap-2 rounded-full p-1 text-sm opacity-60 hover:opacity-100 aria-pressed:bg-white/10 aria-pressed:pr-4 aria-pressed:opacity-100">
          <span className="block size-7 overflow-hidden rounded-full"><WorkArt project={item}/></span>
          {i === slide && item.title}
        </button>)}
      </div>
    </section>
  );
}

export function Row({ title, link, label, children }: { title: string; link: string; label: string; children: ReactNode }) {
  const strip = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ first: true, last: true });
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    function measure() {
      if (!el) return;
      const first = el.scrollLeft < 1;
      const last = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      setEnds((prev) => prev.first === first && prev.last === last ? prev : { first, last });
    }
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => { watch.disconnect(); el.removeEventListener("scroll", measure); };
  }, [children]);
  function scroll(by: number) {
    if (strip.current) strip.current.scrollBy({ left: by * strip.current.clientWidth * .8, behavior: "smooth" });
  }
  return (
    <section aria-label={title} className="mt-20">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold tracking-tight uppercase sm:text-xl">{title}</h2>
        {(!ends.first || !ends.last) && <div className="flex gap-2">
          <button className={darkButton + " size-8 px-0 disabled:opacity-35"} disabled={ends.first} aria-label={"Previous " + title} onClick={() => scroll(-1)}><ChevronLeft className="size-4"/></button>
          <button className={darkButton + " size-8 px-0 disabled:opacity-35"} disabled={ends.last} aria-label={"Next " + title} onClick={() => scroll(1)}><ChevronRight className="size-4"/></button>
        </div>}
        <Link className={darkButton} href={link}>{label}<ChevronRight className="size-4"/></Link>
      </div>
      <div ref={strip} className="flex snap-x snap-mandatory gap-4 overflow-x-auto py-1 [scrollbar-width:none] [&>*]:shrink-0 [&>*]:snap-start">
        {children}
      </div>
    </section>
  );
}

export function CreatorCard({ items }: { items: Project[] }) {
  const p = items[0];
  return (
    <Link href={creatorPath(p)} className="group flex min-w-0 flex-col items-center gap-2 px-1 text-center">
      <span className="block aspect-square w-28 max-w-full rounded-full border-2 border-emerald-300/65 p-1 group-hover:border-white">
        <span className="block size-full overflow-hidden rounded-full"><WorkArt project={p}/></span>
      </span>
      <span className="mt-2 block max-w-full truncate text-base font-medium">{p.creator}</span>
      <small className="text-xs text-white/60">{p.art ? "Original collection" : items.length + (items.length === 1 ? " project" : " projects")}</small>
    </Link>
  );
}

export function WorkCard({ project: p }: { project: Project }) {
  return (
    <article className="min-w-0">
      <Link href={projectPath(p)} className="group block">
        <div className="relative aspect-video overflow-hidden rounded-xl bg-white/5">
          <WorkArt project={p}/>
          <span className="absolute right-3 bottom-3 rounded-md bg-black/75 px-2 py-1 text-xs">
            {p.kind === "video" ? p.art ? "Motion study" : "Video" : "Image"}
          </span>
        </div>
        <h3 className="mt-3 truncate text-base group-hover:underline">{p.title}</h3>
      </Link>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-sm text-white/65">
        <Link href={creatorPath(p)} className="truncate hover:text-white">{p.creator}</Link>
        <span className="shrink-0">{p.permission === "prompt" ? "Remix allowed" : "View only"}</span>
      </div>
    </article>
  );
}

export function Home({ projects, more }: { projects: Project[]; more: ReactNode }) {
  return (
    <>
      <h1 className="sr-only">Community</h1>
      <Showcase/>
      <Row title="Creator spotlight" link="/community/creators" label="All creators">
        {creatorGroups(projects).map((items) => <div className="w-40 sm:w-[188px]" key={items[0].id}><CreatorCard items={items}/></div>)}
      </Row>
      <Row title="Projects" link="/community/projects" label="Browse projects">
        {projects.slice(0, 10).map((p) => <div key={p.id} className="w-[77vw] sm:w-[322px]"><WorkCard project={p}/></div>)}
      </Row>
      {more}
    </>
  );
}
