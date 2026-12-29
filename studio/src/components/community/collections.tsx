import { ArrowLeft, ArrowUpRight, Check, Copy, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { creatorPath, projectPath, remixLink, type Project } from "@/lib/community";
import { challenges, guides, studies } from "@/lib/community-guide";
import { WorkArt } from "./artwork";
import { Avatar, darkButton, lightButton, WorkCard } from "./showcase";
import { Follow, SaveProject, useFollowing, useLocalMarks } from "./follow";
import { Withdraw } from "./share-project";

export function ProjectGrid({ projects }: { projects: Project[] }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 xl:grid-cols-4">
    {projects.map((p) => <WorkCard key={p.id} project={p}/>)}
  </div>;
}

export function Masonry({ projects }: { projects: Project[] }) {
  const shapes = ["aspect-video", "aspect-[9/16]", "aspect-[3/4]", "aspect-[16/10]", "aspect-square"];
  return <div className="columns-2 gap-1 sm:columns-3 sm:gap-4 lg:columns-4 xl:columns-5">
    {projects.map((p, i) => <Link key={p.id} href={projectPath(p)} className={"group relative mb-1 block break-inside-avoid overflow-hidden rounded-lg bg-white/10 sm:mb-4 " + shapes[i % shapes.length]}>
      <WorkArt project={p}/>
      <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/80 to-transparent px-2 pb-2 pt-8 text-sm group-hover:underline">{p.title}</span>
    </Link>)}
  </div>;
}

export function Creators({ groups }: { groups: Project[][] }) {
  return <section aria-label="Creator collections" className="grid gap-3">
    {groups.map((items) => {
      const p = items[0];
      return <div key={p.id} className="grid min-w-0 items-start overflow-hidden rounded-2xl py-5 lg:grid-cols-[416px_1fr] lg:bg-white/5 lg:py-8">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-1 pb-5 sm:px-8 lg:grid">
          <Link href={creatorPath(p)} className="flex min-w-0 items-center gap-4">
            <span className="size-14 shrink-0 overflow-hidden rounded-full lg:size-[85px]"><WorkArt project={p}/></span>
            <div className="min-w-0"><h2 className="truncate text-xl hover:underline">{p.creator}</h2><p className="mt-1 text-sm text-white/65">{p.art ? "Original collection" : "Studio member work"}</p></div>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Follow project={p}/>
            <Link className={darkButton + " hidden sm:inline-flex"} href={creatorPath(p)}>Open profile</Link>
          </div>
          <p className="hidden max-w-72 text-sm text-white/65 lg:block">{p.description}</p>
        </div>
        <div className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:thin] sm:gap-4">
          {items.map((project) => <div key={project.id} className="w-[63.5%] max-w-[407px] shrink-0 snap-start"><WorkCard project={project}/></div>)}
        </div>
      </div>;
    })}
  </section>;
}

function Motion({ item, playing, toggle }: { item: Project; playing: boolean; toggle: () => void }) {
  if (!item.art || item.kind !== "video") return null;
  return <button className={darkButton + " absolute right-4 bottom-4 bg-black/60 hover:bg-black/90"} onClick={toggle}>
    {playing ? <><Pause className="size-4"/>Pause animation</> : <><Play className="size-4"/>Play animation</>}
  </button>;
}

function Reuse({ item }: { item: Project }) {
  const [copy, setCopy] = useState("Copy prompt");
  const link = remixLink(item);
  if (item.permission !== "prompt" || !item.prompt) return <p className="mt-5 text-sm text-white/70">View only. This creator hasn’t offered a prompt for reuse.</p>;
  return (
    <div className="mt-6 rounded-xl bg-white/6 p-4">
      <h2 className="text-lg">Prompt for remixing</h2>
      <p className="my-3 select-text text-sm/6 break-words whitespace-pre-line text-white/80">{item.prompt}</p>
      <div className="flex flex-wrap items-center gap-3">
        {link && <Link href={link} prefetch={false} className={lightButton}>Remix prompt<ArrowUpRight className="size-4"/></Link>}
        <button className={darkButton} onClick={async () => {
          try {
            await navigator.clipboard.writeText(item.prompt!);
            setCopy("Copied");
          } catch {
            setCopy("Select the words above to copy");
          }
        }}>{copy === "Copied" ? <Check className="size-4"/> : <Copy className="size-4"/>}{copy}</button>
      </div>
      <p className="mt-3 text-xs text-white/60">Permission covers these words only. Open the editor to choose a model and review your settings.</p>
    </div>
  );
}

export function ProjectPage({ item, all, owner }: { item: Project; all: Project[]; owner: boolean }) {
  const [playing, setPlaying] = useState(false);
  return <>
    <div className="flex h-8 items-center justify-between">
      <Link href="/community/projects" className="inline-flex items-center gap-1 text-sm text-white/70 hover:text-white"><ArrowLeft className="size-4"/>Projects</Link>
      {owner && !item.art && <Withdraw project={item} leave/>}
    </div>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <section aria-label="Project viewer" className="relative aspect-video overflow-hidden rounded-xl bg-white/5">
          <WorkArt project={item} animate={playing} player/>
          <Motion item={item} playing={playing} toggle={() => setPlaying(!playing)}/>
        </section>
        <section className="p-4 wrap-anywhere sm:px-0">
          <h1 className="text-xl/6 sm:text-2xl/7">{item.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <Link className="inline-flex items-center gap-2 hover:underline" href={creatorPath(item)}><Avatar project={item}/>{item.creator}</Link>
            <Follow project={item}/><SaveProject project={item}/>
            <span className="text-white/60">{item.genre} · {item.art ? "Studio artwork" : "Shared here"}</span>
          </div>
          <p className="mt-5 whitespace-pre-line text-white/80">{item.description}</p>
          <Reuse item={item}/>
        </section>
      </div>
      <aside className="grid min-w-0 content-start gap-5">
        <h2 className="text-lg">More projects</h2>
        {all.filter((other) => other.id !== item.id).slice(0, 5).map((other) => <WorkCard key={other.id} project={other}/>)}
      </aside>
    </div>
  </>;
}

export function Originals() {
  const [item, select] = useState(studies[1]);
  const [playing, setPlaying] = useState(false);
  return (
    <>
      <section className="relative -mx-4 h-[54dvh] overflow-hidden sm:-mx-8 sm:-mt-[68px] sm:h-[75dvh]">
        <WorkArt project={item} animate={playing}/>
        <div className="absolute inset-0 flex flex-col items-center justify-end gap-4 bg-linear-to-t from-black via-transparent to-black/35 pb-12 sm:pb-20">
          <span className="text-xs font-semibold tracking-[.24em] uppercase">Studio originals</span>
          <h1 className="text-center text-4xl font-bold sm:text-6xl">{item.title}</h1>
          <Link className={lightButton} href={projectPath(item)}>Explore project<ArrowUpRight className="size-4"/></Link>
        </div>
        <Motion item={item} playing={playing} toggle={() => setPlaying(!playing)}/>
      </section>
      <div className="mt-16 flex snap-x gap-2 overflow-x-auto pb-5 sm:mt-4 sm:gap-4">
        {studies.map((p) => <button key={p.id} className="w-[45%] shrink-0 snap-start rounded-xl text-left opacity-60 hover:opacity-100 aria-pressed:opacity-100 sm:w-[calc(25%-12px)]"
          aria-pressed={p.id === item.id} onClick={() => { select(p); setPlaying(false); }}>
          <span className="mb-2 block aspect-video overflow-hidden rounded-xl"><WorkArt project={p}/></span>{p.title}
        </button>)}
      </div>
    </>
  );
}

export function Lessons({ challenge = false, id, missing, standalone }: { challenge?: boolean; id?: string; missing?: React.ReactNode; standalone?: boolean }) {
  const [mode, setMode] = useState("all");
  const [ordered, setOrdered] = useState(false);
  const { follows } = useFollowing();
  const progress = useLocalMarks("practice");
  const list = challenge ? challenges : guides;
  const path = "/community/" + (challenge ? "contests" : "blogs");
  const name = challenge ? "Challenges" : "Guides";
  const entry = list.find((item) => item.id === id);
  const filtered = list.filter((post) => {
    if (mode === "following") return follows(studies.find((work) => work.id === post.work)!);
    if (mode === "all") return true;
    return progress.marked(post.id) === (mode === "finished");
  });
  if (ordered) filtered.sort((a, b) => a.title.localeCompare(b.title));
  if (id && !entry) return missing;
  if (entry) return (
    <article className="mx-auto max-w-3xl">
      <Link href={path} className={darkButton}><ArrowLeft className="size-4"/>{name}</Link>
      <div className="mt-5 aspect-video overflow-hidden rounded-2xl"><WorkArt project={studies.find((p) => p.id === entry.work)!}/></div>
      <h1 className="mt-6 text-3xl">{entry.title}</h1>
      <p className="mt-3 text-white/70">{entry.intro}</p>
      <ol className="my-8 grid list-decimal gap-4 pl-5 text-base/7 marker:text-emerald-300">{entry.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      {challenge && <p className="mb-5 text-sm text-white/70">A self-guided studio exercise. There’s no entry fee, deadline or judging.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Link href={entry.href} className={lightButton}>{entry.action}<ArrowUpRight className="size-4"/></Link>
        {challenge ? <button className={darkButton} disabled={!progress.ready} onClick={() => progress.toggle(entry.id)}>
          {progress.marked(entry.id) ? "Mark unfinished" : "Mark as finished"}
        </button> : <Follow project={studies.find((item) => item.id === entry.work)!}/>}
      </div>
    </article>
  );
  return (
    <section aria-label={name}>
      {standalone && <div className="mb-6 flex h-8 items-center gap-2">
        {challenge && <h2 className="mr-auto text-xl uppercase max-sm:sr-only">{name}</h2>}
        <div className="flex min-w-0 gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label={"Filter " + name}>
          {(challenge ? [["all", "All"], ["open", "Unfinished"], ["finished", "Finished"]] : [["all", "All guides"], ["following", "Following"]]).map(([value, label]) =>
            <button className={darkButton + " aria-pressed:bg-white aria-pressed:text-black"} key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>)}
        </div>
        <button className={darkButton + " ml-auto"} onClick={() => setOrdered(!ordered)} aria-label="Sort by title" aria-pressed={ordered}>{ordered ? "Title A–Z" : "Sort"}</button>
      </div>}
      {!filtered.length && <p className="mb-5 rounded-xl bg-white/10 p-5" role="status">{challenge ? "There are no exercises in this group." : "Follow a guide’s creator to keep their guides here."}</p>}
      <div className={challenge ? "flex snap-x gap-4 overflow-x-auto" : "grid gap-x-10 gap-y-6 py-2 md:grid-cols-2 xl:grid-cols-3"}>
        {filtered.map((lesson) => <article key={lesson.id} className={challenge ? "w-3/4 max-w-96 shrink-0 snap-start" : ""}>
          <Link href={path + "/" + lesson.id} className="group">
            <div className={(challenge ? "aspect-[3/4]" : "aspect-video") + " overflow-hidden rounded-xl"}>
              <WorkArt project={studies.find((p) => p.id === lesson.work)!}/>
            </div>
            <h3 className="mt-3 text-lg group-hover:underline">{lesson.title}</h3>
            <p className="mt-1 text-sm/5 text-white/65">{lesson.intro}</p>
            <small className="mt-2 block text-xs text-white/70">{challenge ? progress.marked(lesson.id) ? "Finished" : "Practice brief" : studies.find((item) => item.id === lesson.work)!.creator}</small>
          </Link>
        </article>)}
      </div>
      {challenge && <p className="mt-6 text-sm text-white/65">Practice at your own pace. No competitions or prizes are running here.</p>}
    </section>
  );
}
