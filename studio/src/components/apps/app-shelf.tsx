"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { APP_DESTINATIONS } from "@/lib/app-destinations";
import { AppArt } from "./app-art";

const rows = [
  { title: "Start with a picture", tools: ["angles", "ai-headshot-generator", "color-grading", "ai-stylist", "expand-image"] },
  { title: "Clips and cutouts", tools: ["transitions", "recast", "video-background-remover", "image-background-remover", "character-swap"] },
  { title: "Portraits and style", tools: ["skin-enhancer", "face-swap", "relight", "outfit-swap", "meme-generator"] },
];

function Shelf({ row }: { row: typeof rows[number] }) {
  const track = useRef<HTMLDivElement>(null);
  const move = (direction: number) => {
    const el = track.current;
    if (!el) return;
    const step = (el.firstElementChild?.clientWidth ?? 235) + 16;
    el.scrollBy({ left: direction * step, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  return (
    <section aria-label={row.title}>
      <div className="mb-5 flex items-center gap-1">
        <h2 className="mr-auto text-[28px]/9 font-semibold">{row.title}</h2>
        <button className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted hover:bg-accent xl:hidden" aria-label={"Previous in " + row.title} onClick={() => move(-1)}>
          <ChevronLeft className="size-4"/>
        </button>
        <button className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted hover:bg-accent xl:hidden" aria-label={"Next in " + row.title} onClick={() => move(1)}>
          <ChevronRight className="size-4"/>
        </button>
      </div>
      <div ref={track} className="flex snap-x snap-mandatory gap-4 overflow-x-auto [scrollbar-width:none] xl:grid xl:grid-cols-5">
        {row.tools.map((slug) => {
          const app = APP_DESTINATIONS.find((item) => item.slug === slug)!;
          return (
            <Link key={app.id} href={"/apps/" + slug} prefetch={false}
              className="group relative isolate flex aspect-[9/16] w-[min(72vw,241px)] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-2xl bg-muted p-4 text-white outline-offset-[-3px] xl:w-auto">
              <div className="absolute inset-0 -z-10"><AppArt item={app}/></div>
              <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/10 to-transparent"/>
              <h3 className="text-[21px]/6 font-semibold drop-shadow-md">{app.title}</h3>
              <span className="mt-4 inline-flex h-12 items-center justify-between gap-2 rounded-xl bg-black/40 px-4 text-sm font-medium ring-1 ring-white/20 backdrop-blur-md transition-colors group-hover:bg-white group-hover:text-black">
                Try this app<ArrowUpRight className="size-4"/>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function AppShelf() {
  return (
    <div className="space-y-8">
      {rows.map((row) => <Shelf key={row.title} row={row}/>)}
      <Link href="/community" className="flex items-center justify-between gap-4 rounded-2xl bg-muted p-6 hover:bg-accent">
        <span><strong className="block text-lg font-medium">Explore Community</strong><span className="text-sm text-muted-foreground">Browse shared projects and find prompts you can remix.</span></span>
        <ArrowUpRight className="size-6 shrink-0"/>
      </Link>
    </div>
  );
}
