"use client";

import Image from "next/image";
import { ChevronLeft, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { creatorId, GENRES, type Project } from "@/lib/community";
import { creatorGroups, SECTIONS, sectionPath, selectProjects, studies, type Route, type Section } from "@/lib/community-guide";
import { Creators, Lessons, Masonry, Originals, ProjectGrid, ProjectPage } from "./collections";
import { Follow, useFollowing, useLocalMarks } from "./follow";
import { AddWork, useGallery, Withdraw } from "./share-project";
import { Avatar, darkButton, Home, lightButton } from "./showcase";

function SearchWindow({ projects }: { projects: Project[] }) {
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const items = selectProjects(projects, term, "", "recent");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><button aria-label="Search community" className="flex h-11 items-center gap-2 rounded-lg px-1 text-sm lg:h-8 lg:w-52 lg:bg-white/5 lg:px-3 lg:text-white/60">
        <Search className="size-4"/><span className="hidden lg:inline">Search community</span>
      </button></DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogTitle>Search community</DialogTitle>
        <DialogDescription>Find a project by title, creator or category.</DialogDescription>
        <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Find a project" className="rounded-lg border px-3 py-2" placeholder="Title or creator"/>
        <div className="grid max-h-[54dvh] gap-2 overflow-y-auto">
          {items.length ? items.map((p) => <Link key={p.id} href={"/community/projects/" + p.id} onClick={() => setOpen(false)} className="flex min-w-0 items-center gap-3 rounded-lg p-2 hover:bg-muted">
            <Avatar project={p}/><span className="truncate">{p.title}<small className="block truncate text-muted-foreground">{p.creator}</small></span>
          </Link>) : <p role="status">No matches. Try a shorter title or a different name.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Header({ section, projects, owner }: { section: Section; projects: Project[]; owner: boolean }) {
  return (
    <header className="relative z-10 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 px-3 text-sm lg:flex lg:h-[52px] lg:gap-5">
      <Link aria-label="Return to studio" href="/" className="row-start-1 flex h-9 items-center gap-1 rounded-lg bg-white/10 px-1 hover:bg-white/20">
        <ChevronLeft className="size-4"/><Image unoptimized src="/icon.svg" width="28" height="28" alt="OpenHiggsfield"/>
      </Link>
      <Link href="/community" className="col-start-2 row-start-1 flex h-14 items-center justify-center pr-6 text-base font-medium lg:hidden">Community</Link>
      <nav aria-label="Community sections" className="col-span-2 row-start-2 flex h-11 min-w-0 gap-4 overflow-x-auto [scrollbar-width:none] lg:h-8 lg:gap-5">
        {(Object.keys(SECTIONS) as Section[]).map((s) => (
          <Link key={s} href={sectionPath(s)} aria-current={section === s ? "page" : undefined}
            className="inline-flex shrink-0 items-center border-b-2 border-transparent text-white/60 hover:text-white aria-[current]:text-white max-lg:aria-[current]:border-white">
            {s === "home" ? <><span className="lg:hidden">Home</span><span className="hidden lg:inline">Community</span></> : SECTIONS[s]}
          </Link>
        ))}
      </nav>
      <div className="col-start-3 row-start-2 lg:ml-4"><SearchWindow projects={projects}/></div>
      {owner && <div className="col-start-3 row-start-1"><AddWork/></div>}
    </header>
  );
}

function Browse({ section, projects }: { section: Section; projects: Project[] }) {
  const [category, filter] = useState("");
  const [order, sort] = useState("recent");
  const { follows } = useFollowing();
  const saved = useLocalMarks("saved");
  const subset = category === "following" ? projects.filter(follows) : category === "saved" ? projects.filter((p) => saved.marked(p.id)) : projects;
  const items = selectProjects(subset, "", ["following", "saved"].includes(category) ? "" : category, order);
  const choices = section === "creators" ? [
    ["", "All creators"], ["members", "Shared here"], ["following", "Following"],
  ] : [
    ["", "All"], ["saved", "Saved"], ["members", "Shared here"], ["remix", "Can remix"], ["image", "Images"], ["video", "Motion"],
    ...GENRES.filter((genre) => projects.some((p) => p.genre === genre)).map((genre) => [genre, genre]),
  ];
  return (
    <>
      <h1 className="sr-only">{SECTIONS[section]}</h1>
      <div className="mb-6 flex h-8 items-center gap-3">
        <div role="group" aria-label="Filter projects" className="flex flex-1 gap-2 overflow-x-auto [scrollbar-width:none]">
          {choices.map(([value, label]) => <button className={darkButton + " aria-pressed:bg-white aria-pressed:text-black"} key={value} aria-pressed={category === value} onClick={() => filter(value)}>{label}</button>)}
        </div>
        <select aria-label="Sort projects" className="h-8 rounded-lg bg-zinc-900 px-2 text-sm" value={order} onChange={(e) => sort(e.target.value)}>
          <option value="recent">Latest</option>
          <option value="name">Title A–Z</option>
        </select>
      </div>
      {!items.length ? (
        <div className="grid justify-items-center gap-4 rounded-xl border border-white/15 px-4 py-16 text-center">
          <p role="status">{category === "saved" ? "Open a project and choose Save project to keep it on this device." : category === "following" ? "Follow a creator to find their work here on this device." : category === "members" ? "No work has been shared with you in this studio yet." : "No projects match this filter."}</p>
          <button className={lightButton} onClick={() => filter("")}>Show all projects</button>
        </div>
      ) : section === "creators" ? <Creators groups={creatorGroups(items)}/> : section === "generations" ? <Masonry projects={items}/> : <ProjectGrid projects={items}/>}
    </>
  );
}

function Missing({ loading }: { loading: boolean }) {
  return (
    <div className="mx-auto max-w-4xl text-center">
      {loading ? <p role="status">Loading projects…</p> : <>
        <h1 className="mt-20 text-3xl">Unavailable in this studio</h1>
        <p className="mx-auto my-5 max-w-lg text-white/70">This link may belong to a different studio, or the creator may have withdrawn the work. You can still explore these local examples.</p>
        <Link href="/community/projects" className={lightButton}>Browse local projects</Link>
        <div className="mt-12 text-left"><ProjectGrid projects={studies.slice(0, 4)}/></div>
      </>}
    </div>
  );
}

function Content({ route: { section, id }, all, owner, busy }: { route: Route; all: Project[]; owner: boolean; busy: boolean }) {
  const missing = <Missing loading={busy}/>;
  if (section === "home") return <Home projects={all} more={
    <div className="mt-20">
      <h2 className="mb-5 text-xl uppercase">Studio guides</h2>
      <Lessons/>
    </div>
  }/>;
  if (section === "originals") return <Originals/>;
  if (section === "contests" || section === "blogs") return <>
    {!id && <h1 className="sr-only">{SECTIONS[section]}</h1>}
    <Lessons challenge={section === "contests"} id={id} missing={missing} standalone/>
  </>;
  if (section === "projects" && id) {
    const item = all.find((p) => p.id === id);
    return item ? <ProjectPage item={item} all={all} owner={owner}/> : missing;
  }
  if (section === "creators" && id) {
    const works = all.filter((p) => creatorId(p) === id);
    if (!works.length) return missing;
    return <>
      <Link href="/community/creators" className={darkButton}>All creators</Link>
      <div className="my-10 flex items-center gap-4 wrap-anywhere"><Avatar project={works[0]}/><h1 className="text-3xl">{works[0].creator}</h1><Follow project={works[0]}/></div>
      <ProjectGrid projects={works}/>
    </>;
  }
  return <Browse projects={all} section={section}/>;
}

export function Community(route: Route) {
  const gallery = useGallery();
  const all = [...gallery.projects, ...studies];
  return (
    <div className="min-h-dvh bg-black pt-[env(safe-area-inset-top)] text-white">
      <Header section={route.section} projects={all} owner={gallery.owner}/>
      <div role="main" className={"mx-auto max-w-[1920px] px-4 pb-20 sm:px-8 " + (route.section === "home" ? "lg:pt-4" : "pt-4")}>
        {gallery.failed && <p role="alert" className="mb-5 flex flex-wrap items-center gap-3">Couldn’t load member projects.<button className={darkButton} onClick={() => gallery.reload()}>Try again</button></p>}
        <Content route={route} all={all} owner={gallery.owner} busy={gallery.busy}/>
        {!!gallery.unavailable.length && <section className="mt-16 rounded-lg bg-white/10 p-4">
          <h2>Hidden from members</h2>
          <p className="my-3 text-sm text-white/65">These files are no longer available. You can remove the old listings.</p>
          {gallery.unavailable.map((p) => <div key={p.id} className="flex items-center justify-between gap-2"><span className="truncate">{p.title}</span><Withdraw project={p}/></div>)}
        </section>}
      </div>
    </div>
  );
}
