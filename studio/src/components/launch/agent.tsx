"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUp, BookOpen, Boxes, Calendar, Command, Gamepad2, MessageSquare, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useSkills } from "@/components/assist/hooks";
import { useHydrated, useIsOwner } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { ASSIST_PROMPT_MAX } from "@/lib/assist";
import { agentDraftUrl, agentEntries, markets, matchesAgentEntry, type AgentEntry, type AgentMarket } from "@/lib/agent-directory";
import css from "./agent.module.css";

const browse = [
  ["/supercomputer", "Start", Sparkles], ["/chat/make", "Projects", MessageSquare],
  ["/chat/memory", "Memory", BookOpen], ["/chat/scheduled", "Schedule", Calendar],
  ["/supercomputer/marketplace/apps", "Apps", Boxes], ["/supercomputer/marketplace/skills", "Skills", Command],
  ["/supercomputer/marketplace/games", "Games", Gamepad2],
] as const;

export function AgentShell({ children, active }: { children: ReactNode; active?: AgentMarket }) {
  const owner = useIsOwner();
  return <div className={css.shell}>
    <aside>
      <Link className={css.brand} href="/">{BRAND.name}</Link>
      <nav aria-label="Agent workspace">
        {browse.map(([href, label, Icon]) => {
          if (!owner && ["Memory", "Schedule"].includes(label)) return null;
          return <Link href={href} key={href} aria-current={(active ?? "start") === label.toLowerCase() ? "page" : undefined}><Icon size={17}/>{label}</Link>;
        })}
      </nav>
    </aside>
    <div role="main">{children}</div>
  </div>;
}

const examples = [
  ["One still", "Design a studio photograph of a blue travel mug on a pale clay plinth, lit by a tall window."],
  ["A short film", "Plan three shots of a heron landing by a footbridge. Start wide and end on the water."],
  ["A voiceover", "Write a twenty second tour of a small solar observatory for a school visit."],
];

export function AgentPrompt({ hero = false }: { hero?: boolean }) {
  const hydrated = useHydrated();
  const [brief, setBrief] = useState("");
  const router = useRouter();
  return <>
    <form className={css.prompt} data-hero={hero} onSubmit={event => {
      event.preventDefault();
      if (brief.trim()) router.push(agentDraftUrl(brief));
    }}>
      <input name="prompt" value={brief} onChange={event => setBrief(event.target.value)} maxLength={ASSIST_PROMPT_MAX}
        aria-label="Project brief" placeholder="What would you like to make?" disabled={!hydrated} required />
      <button disabled={!brief.trim()} aria-label="Continue to draft"><ArrowUp size={21}/></button>
    </form>
    <div className={css.examples}>{examples.map(([label, prompt]) =>
      <button type="button" key={label} disabled={!hydrated} aria-pressed={brief === prompt} onClick={() => setBrief(prompt)}>{label}</button>)}</div>
    <p className={css.hint}>Review the draft in Chat before anything runs. The draft opens in the address bar.</p>
  </>;
}

export function AgentStart() {
  return <AgentShell>
    <div className={css.start}>
      <h1>Start a project</h1>
      <AgentPrompt />
      <section className={css.tray} aria-label="Browse the studio">
        <h2>Explore</h2>
        <div>{markets.map((name, index) =>
          <Link key={name} href={"/supercomputer/marketplace/" + name}>
            <span aria-hidden style={{ backgroundImage: "url(/brand/art/" + ["image", "audio", "effects"][index] + ".svg)" }} />
            {name} <ArrowRight size={15}/>
          </Link>)}</div>
      </section>
    </div>
  </AgentShell>;
}

function EntryList({ items }: { items: AgentEntry[] }) {
  const [filter, setFilter] = useState("");
  const visible = items.filter(entry => matchesAgentEntry(entry, filter));
  return <div className={css.list}>
    <input type="search" aria-label="Search collection" placeholder="Search this collection" value={filter} onChange={event => setFilter(event.target.value)}/>
    <p role="status">{visible.length} {visible.length === 1 ? "result" : "results"}</p>
    {!visible.length && <p>No matches. {filter && <button onClick={() => setFilter("")}>Clear search</button>}</p>}
    <section aria-label="Collection">{visible.map((item, index) => <article key={item.href}>
      <Link href={item.href} prefetch={false}>
        <div aria-hidden style={{ backgroundImage: "url(/brand/art/" + ["image", "cinema", "effects", "editor", "video", "audio"][index % 6] + ".svg)" }}/>
        <small>{item.group}</small><h2>{item.name}<ArrowRight size={18}/></h2>
        <p>{item.detail}</p>
      </Link>
      {item.secondary && <Link className={css.detail} href={item.secondary}>Open draft</Link>}
    </article>)}</section>
  </div>;
}

function Skills() {
  const skills = useSkills();
  return skills.isError ? <p role="alert">Could not load your skills. <button className={css.detail} onClick={() => void skills.refetch()}>Retry</button></p> :
    !skills.data ? <p role="status">Checking installed skills…</p> : <EntryList items={agentEntries("skills", skills.data)} />;
}

export function AgentDirectory({ section }: { section: AgentMarket }) {
  const [title, intro, destination, action] = {
    skills: ["Skills", "Find an installed recipe or a set of instructions. Read its steps before opening a draft.", "/chat/skills", "Manage skills"],
    apps: ["Apps", "Start with the picture you have. Pick a technique and check the inputs before opening its editor.", "/apps", "All apps"],
    games: ["Games", "Choose a mechanic, draw the pieces and build a playable game in your browser.", "/games-intro", "Start a game"],
  }[section];
  return <AgentShell active={section}>
    <div className={css.directory}>
      <section className={css.banner}>
        <h1>{title}</h1><p>{intro}</p><Link href={destination}>{action}<ArrowRight size={18}/></Link>
      </section>
      {section === "skills" ? <Skills /> : <EntryList items={agentEntries(section)} />}
    </div>
  </AgentShell>;
}
