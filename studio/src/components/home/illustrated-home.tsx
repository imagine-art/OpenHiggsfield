"use client";

import { ArrowRight, ArrowUpRight, AudioLines, ChevronLeft, ChevronRight, Clapperboard, ImageIcon, Layers, Network, Video } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const features = [
  ["image", "Image studio", "Start from a prompt", "/image"],
  ["cinema", "Cinema", "Plan a sequence of shots", "/cinema"],
  ["video", "Video studio", "Bring a frame to life", "/video"],
  ["audio", "Sound studio", "Record or generate a voice", "/audio"],
  ["effects", "Effects", "Explore a new look", "/effects"],
  ["editor", "Film editor", "Assemble the final cut", "/editor"],
] as const;

const tools = [
  [ImageIcon, "Image", "Create a picture", "/image"],
  [Video, "Video", "Animate a still", "/video"],
  [Clapperboard, "Cinema", "Direct the camera", "/cinema"],
  [Layers, "Layers", "Edit a composition", "/layers"],
  [Network, "Canvas", "Connect steps", "/canvas"],
  [AudioLines, "Audio", "Build a soundtrack", "/audio"],
] as const;

function FeatureStrip() {
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ first: true, last: false });
  useEffect(() => {
    const el = strip.current!;
    const update = () => {
      const first = el.scrollLeft <= 1;
      const last = el.scrollLeft >= el.scrollWidth - el.clientWidth - 1;
      setEdges(old => old.first === first && old.last === last ? old : { first, last });
    };
    const resize = new ResizeObserver(update);
    resize.observe(el);
    el.addEventListener("scroll", update);
    return () => {
      resize.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);
  function move(by: number) {
    const el = strip.current!;
    const gap = parseFloat(getComputedStyle(el).columnGap);
    el.scrollBy({ left: by * ((el.firstElementChild?.clientWidth ?? 0) + gap) });
  }
  return (
    <section className="group/strip relative" aria-label="Featured studios">
      <div ref={strip} data-feature-strip="" className="scrollbar-none flex snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth">
        {features.map(([art, name, action, href]) => (
          <Link key={art} href={href} prefetch={false} className="group/card w-[min(312px,100%)] shrink-0 snap-start rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:w-[512px]">
            <div className="relative isolate flex aspect-video items-end overflow-hidden rounded-lg bg-muted p-5 text-white md:p-7">
              <div aria-hidden className="absolute inset-0 -z-20 bg-cover bg-center motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover/card:scale-105" style={{ backgroundImage: "url(/brand/art/" + art + ".svg)" }} />
              <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-black/75 to-transparent" />
              <h2 className="font-heading text-[28px] leading-tight font-semibold tracking-tight md:text-[40px]">{name}</h2>
            </div>
            <p className="flex h-8 items-center justify-between gap-3 px-0.5 text-sm font-medium">{action}<ArrowUpRight className="size-4" aria-hidden /></p>
          </Link>
        ))}
      </div>
      {([-1, 1] as const).map(by => (
        <button key={by} type="button" aria-label={by < 0 ? "Previous featured studios" : "Next featured studios"}
          disabled={by < 0 ? edges.first : edges.last} onClick={() => move(by)}
          className={cn("absolute top-[calc(50%-1rem)] grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-black/65 text-white opacity-0 transition-opacity group-hover/strip:opacity-100 focus-visible:opacity-100 disabled:invisible [@media(hover:none)]:opacity-100", by < 0 ? "left-2" : "right-2")}>
          {by < 0 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
        </button>
      ))}
    </section>
  );
}

/** An owner without a configured engine gets the actual local check in the same space. */
export function IllustratedHome({ setup, cloudOnly, owner }: { owner: boolean; setup?: ReactNode; cloudOnly: boolean }) {
  return (
    <div className="mx-auto w-full max-w-[1800px] min-w-0 px-4 pt-6 md:px-5">
      <FeatureStrip />
      <div data-studio-setup="" className="mt-7">
        {setup || (
          <Link href={owner ? cloudOnly ? "/settings#cloud" : "/settings#get-started" : "/connect"} prefetch={false}
            className="group relative isolate flex min-h-[216px] flex-col justify-center gap-4 overflow-hidden rounded-[20px] border bg-muted px-6 py-4 md:min-h-[104px] md:flex-row md:items-center md:justify-between">
            <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-primary/5 via-primary/10 to-primary/25" />
            <div className="space-y-1">
              <h2 className="font-heading text-2xl leading-7 tracking-tight md:text-[28px] md:leading-8">{owner ? "Generation settings" : "Set up your own GPU"}</h2>
              <p className="text-sm leading-5 text-muted-foreground">{owner ? cloudOnly ? "Review your API keys and preferred provider." : "Use an API or run models on your GPU." : "Check your local connection and see which models are ready."}</p>
            </div>
            <span className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-xl bg-foreground px-5 text-sm font-medium text-background">
              {cloudOnly ? "Open settings" : "View setup"}<ArrowRight className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden />
            </span>
          </Link>
        )}
      </div>
      <div data-studio-tools="" className="mt-12 grid gap-4 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1fr)]">
        <section className="relative isolate flex min-h-[212px] flex-col items-center justify-center overflow-hidden rounded-2xl bg-muted text-center text-white lg:min-h-[264px]">
          <div aria-hidden className="absolute inset-0 -z-10 bg-[url('/brand/art/editor.svg')] bg-cover bg-center" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-black/45" />
          <h2 className="font-heading text-2xl leading-7 tracking-tight md:text-[28px] md:leading-8">Turn a prompt into<br />a finished shot</h2>
          <Link href="#start-creating" prefetch={false}
            onNavigate={event => {
              const composer = document.getElementById("start-creating");
              if (!composer) return;
              // Keep the router history intact so Back from a tool returns to this screen.
              event.preventDefault();
              composer.scrollIntoView({ block: "center" });
              composer.querySelector("textarea")?.focus({ preventScroll: true });
            }}
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-medium text-black hover:bg-zinc-100">
            Start creating<ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
        <section aria-label="Quick tools" className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {tools.map(([Icon, name, action, href]) => (
            <Link key={href} href={href} prefetch={false} className="group flex min-h-[124px] flex-col justify-between gap-2 rounded-2xl border bg-card px-4 py-4 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:px-5">
              <span className="flex items-center justify-between"><Icon aria-hidden className="size-5" /><ArrowUpRight aria-hidden className="size-4 text-muted-foreground group-hover:text-foreground" /></span>
              <div>
                <h3 className="text-base leading-tight font-medium">{name}</h3>
                <p className="mt-1 text-[13px] leading-4 text-muted-foreground">{action}</p>
              </div>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
