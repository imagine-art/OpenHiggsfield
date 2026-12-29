"use client";

import { Clapperboard, Film, FolderOpen, Library, PanelLeft, Plus, Scissors, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ColabProjectButton } from "@/components/gpu/colab-studio";
import { Button } from "@/components/ui/button";
import type { CinemaProject } from "@/lib/catalog/cinema";
import { starterHref, type StarterCardData } from "@/lib/starters/types";
import { cn } from "@/lib/utils";

const links = [
  ["Projects", "#projects", FolderOpen],
  ["Elements", "/elements", Users],
  ["Library", "/library", Library],
  ["Editor", "/editor", Scissors],
] as const;

export function ProjectRail({ projects, query, onCreate }: { projects: CinemaProject[]; query: string; onCreate: () => void }) {
  const [compact, setCompact] = useState(false);
  const row = "flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-lg text-sm hover:bg-accent sm:justify-start sm:px-3 [&_svg]:size-4 [&_svg]:shrink-0";
  return (
    <aside aria-label="Cinema projects" className={cn("sticky top-chrome h-content w-[57px] shrink-0 overflow-y-auto border-r bg-sidebar/40 p-2 sm:p-3", compact ? "sm:w-16 sm:[&_span]:hidden" : "sm:w-[240px]")}>
      <div className="mb-4 flex items-center gap-1">
        <Link href="/cinema" title="Cinema" aria-label="Cinema" className={cn(row, "min-w-0 flex-1 font-heading text-base", compact && "sm:hidden")}>
          <Clapperboard className="text-brand-text" /><span className="hidden sm:block">Cinema</span>
        </Link>
        <Button size="icon-sm" variant="ghost" className="hidden sm:flex" onClick={() => setCompact(!compact)} aria-label={compact ? "Expand project rail" : "Collapse project rail"}><PanelLeft /></Button>
      </div>
      <nav aria-label="Cinema shortcuts" className="space-y-0.5">
        {links.map(([label, href, Icon]) => <Link key={href} href={href} title={label} aria-label={label} className={cn(row, href === "#projects" ? "bg-accent" : "text-muted-foreground hover:text-foreground")}>
          <Icon /><span className="hidden sm:block">{label}</span>
        </Link>)}
      </nav>
      <div className="mt-5 space-y-1 border-t pt-4">
        <span className="hidden px-3 pb-1 text-xs font-medium text-muted-foreground sm:block">Projects</span>
        <button className={cn(row, "border border-dashed border-border-strong text-brand-text")} onClick={onCreate} title="New project" aria-label="New project">
          <Plus /><span className="hidden sm:block">New project</span>
        </button>
        {projects.map((p) => (
          <Link key={p.id} href={`/cinema/${p.id}${query}`} title={p.name} aria-label={`Open ${p.name}`} className={row}>
            <Film /><span className="hidden truncate sm:block">{p.name}</span>
          </Link>
        ))}
      </div>
    </aside>
  );
}

// Original poster studies, independent of the optional examples and model-generated artwork.
function Poster({ index }: { index: number }) {
  const palettes = [
    ["#192b47", "#cb8a68", "#f8d099"],
    ["#201e38", "#575690", "#df9fa0"],
    ["#112e32", "#287173", "#b7e3c7"],
  ];
  const [ink, sky, sun] = palettes[index % palettes.length];
  return (
    <span aria-hidden="true" className="relative block size-full overflow-hidden rounded-[inherit]" style={{ background: `linear-gradient(165deg, ${ink}, ${sky} 64%, ${sun})` }}>
      <span className="absolute top-[21%] left-[61%] aspect-square w-[22%] rounded-full" style={{ background: sun }} />
      <span className="absolute inset-0 opacity-70" style={{ background: ink, clipPath: "polygon(0 58%, 25% 32%, 53% 73%, 68% 59%, 100% 78%, 100% 100%, 0 100%)" }} />
      <span className="absolute inset-0" style={{ background: ink, clipPath: "polygon(0 90%, 45% 64%, 72% 79%, 100% 54%, 100% 100%, 0 100%)" }} />
      <span className="absolute inset-x-[8%] bottom-[12%] h-px bg-white/45" />
      <span className="absolute top-[12%] left-[8%] rounded-sm border border-white/60 px-1 font-mono text-[8px] text-white md:text-xs">0{index + 1}</span>
    </span>
  );
}

export function ProjectOpener({ starters, owner, onCreate, loading = false }: {
  starters: StarterCardData[]; owner: boolean; onCreate: () => void; loading?: boolean;
}) {
  const [chosen, select] = useState(0);
  const index = chosen < starters.length ? chosen : 0;
  const current = starters[index];
  const frame = "relative z-10 block aspect-video w-[124px] shrink-0 rounded-lg shadow-2xl ring-1 ring-white/15 md:w-[277px] md:rounded-xl";
  return (
    <section className="flex flex-col items-center pt-[105px] pr-px pb-10 text-center md:pt-[17px] md:pr-[5px] md:pb-14" aria-busy={loading} aria-label={loading ? "Loading projects" : "Start a film"}>
      <div className="relative flex w-full max-w-[250px] items-center justify-center md:max-w-[555px]">
        {[-1, 1].map((by) => {
          const other = (index + by + starters.length) % starters.length;
          const preview = <Poster index={starters.length > 1 ? other : by === 1 ? 1 : 2} />;
          const side = cn("absolute h-[50px] w-[36%] rounded-md brightness-75 transition hover:brightness-100 max-md:-translate-y-px md:h-[112px] md:rounded-xl", by === -1 ? "left-0" : "right-0");
          return starters.length > 1
            ? <button key={by} className={side} aria-label={by === -1 ? "Previous film" : "Next film"} onClick={() => select(other)}>{preview}</button>
            : <span key={by} className={side}>{preview}</span>;
        })}
        {current ? <Link href={starterHref(current, owner)} className={frame} aria-label={`Preview ${current.name}`}><Poster index={index} /></Link>
          : <button onClick={onCreate} disabled={loading} className={frame} aria-label="Start a blank film"><Poster index={0} /></button>}
      </div>
      <h1 className="mt-[42px] w-full max-w-[592px] font-heading text-[23px] leading-[27px] md:mt-[45px] md:text-[32px] md:leading-9">Cinema</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">Plan shots, direct your cast and assemble a film.</p>
      {current && <Link className="mt-2 text-sm text-brand-text hover:underline" href={starterHref(current, owner)}>Preview {current.name}</Link>}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button onClick={onCreate}><Plus />New project</Button>
        <ColabProjectButton project="cinema" />
      </div>
    </section>
  );
}
