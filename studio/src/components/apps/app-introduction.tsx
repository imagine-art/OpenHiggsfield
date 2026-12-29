"use client";

import { ArrowRight, ChevronLeft, Image as Picture, Video } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PhoneBar } from "@/components/phone-bar";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { Input } from "@/components/ui/input";
import { APP_DESTINATIONS, openApp, type AppDestination } from "@/lib/app-destinations";
import { cn } from "@/lib/utils";
import { AppArt } from "./app-art";

function Preparation({ app }: { app: AppDestination }) {
  const [source, setSource] = useState<SlotValue | null>(null);
  const [caption, setCaption] = useState("");
  const href = source?.uploading ? null : openApp(app, source?.ref, caption);
  const action = "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 text-base font-semibold text-primary-foreground hover:bg-primary/90";
  return (
    <div className="flex h-full min-w-0 flex-col justify-end gap-4">
      <div className="flex min-h-24 flex-1 items-center gap-4 rounded-xl bg-muted/60 p-3 sm:p-5">
        <div className="shrink-0 md:[&_[data-slot-key]]:size-32">
          <MediaSlot slotKey="source" label={app.input} size="lg" kind={app.media ?? "image"} value={source} onChange={setSource}/>
        </div>
        <div className="min-w-0 text-sm">
          <p className="font-medium">{source ? source.uploading ? "Preparing file" : "File ready" : "Choose a file or drop it here"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{source ? "Use the preview to inspect or remove it." : "Use Library or add a file from this device. You can also choose later."}</p>
        </div>
      </div>
      {app.id === "app-meme-generator" && <label className="text-sm font-medium">Caption
        <Input value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={200} placeholder="Write a short line"/>
      </label>}
      {href ? <Link className={action} href={href} prefetch={false}>Open editor<ArrowRight className="size-5"/></Link> :
        <button disabled className={cn(action, "opacity-60")}>{source?.uploading ? "Finish or cancel the upload" : "Choose a local library file"}</button>}
    </div>
  );
}

function Poster({ app }: { app: AppDestination }) {
  return <div className="relative overflow-hidden rounded-xl bg-muted">
    <AppArt item={app}/>
    <span className="absolute bottom-3 left-3 rounded-full bg-black/65 px-3 py-1 text-xs text-white">Illustration</span>
  </div>;
}

function IntroCard({ app }: { app: AppDestination }) {
  const face = app.id === "app-face-swap";
  return <>
    {face && <nav aria-label="Choose media" className="mb-4 flex h-10 max-w-[360px] rounded-xl bg-muted p-1 sm:ml-28">
      <span aria-current="page" className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-background text-sm"><Picture className="size-4"/>Photo</span>
      <Link href="/apps/app-video-face-swap" className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg text-sm hover:bg-background/50"><Video className="size-4"/>Video</Link>
    </nav>}
    <section aria-label={app.title} className="grid gap-4 rounded-[24px] border bg-card p-[15px] md:grid-cols-2 md:gap-0 md:p-2">
      <div className="md:col-start-1 md:row-start-1 md:pr-14 md:pl-4">
        <h1 className="mt-0 text-2xl/7.5 font-semibold md:mt-4 md:text-[40px]/12">{app.title}</h1>
        <p className="mt-2 text-sm/5 text-muted-foreground md:text-base/6">{app.intro}</p>
      </div>
      <div className="aspect-video overflow-hidden rounded-xl md:col-start-2 md:row-span-2 md:row-start-1 md:aspect-square [&>div]:size-full"><Poster app={app}/></div>
      <div className="md:col-start-1 md:row-start-2 md:py-4 md:pr-14 md:pl-4"><Preparation app={app}/></div>
    </section>
  </>;
}

function Immersive({ app }: { app: AppDestination }) {
  return (
    <section className="relative grid min-h-[calc(100dvh-116px)] place-items-center overflow-hidden rounded-3xl">
      <div className="absolute inset-0 -z-0" aria-hidden><AppArt item={app}/></div>
      <div className="absolute inset-0 bg-linear-to-t from-black/95 via-black/35 to-black/15"/>
      <div className="relative mt-48 grid justify-items-center px-3 pb-12 text-center text-white">
        <span className="mb-3 text-xs tracking-[.16em] uppercase">Studio illustration</span>
        <h1 className="text-[32px]/9 font-semibold">{app.title}</h1>
        <p className="my-5 max-w-96 text-base">{app.intro}</p>
        <Link href={"/apps/" + app.id} className="inline-flex h-14 w-full max-w-[360px] items-center justify-center gap-3 rounded-xl bg-white px-5 text-lg font-semibold text-black hover:bg-emerald-200">
          Open editor<ArrowRight className="size-5"/>
        </Link>
      </div>
    </section>
  );
}

export function AppIntroduction({ app }: { app: AppDestination }) {
  const immersive = ["app-angles", "app-relight", "app-skin-enhancer"].includes(app.id);
  const compact = ["app-color-grading", "app-meme-generator"].includes(app.id);
  const others = APP_DESTINATIONS.filter((item) => item.id !== app.id);
  return (
    <div className="min-h-content" data-app-intro={app.slug}>
      <PhoneBar/>
      <div className={cn("relative mx-auto px-4 pb-20", !immersive && "max-w-[1312px] min-[1440px]:pt-[7px]")}>
        <nav aria-label="Apps" className={cn("flex h-10 items-center text-sm text-muted-foreground md:h-8", !immersive && "min-[1440px]:absolute min-[1440px]:top-2 min-[1440px]:-left-12")}>
          <Link href="/apps" className="inline-flex items-center gap-1 hover:text-foreground"><ChevronLeft className="size-4"/>Apps</Link>
        </nav>
        {immersive ? <Immersive app={app}/> : compact ? (
          <section className="mx-auto grid max-w-4xl justify-items-center text-center">
            <h1 className="text-3xl/9 font-semibold md:text-5xl/14">{app.title}</h1>
            <p className="mt-2 text-muted-foreground">{app.intro}</p>
            <div className="my-6 grid w-full items-center gap-6 text-left md:grid-cols-2">
              <div className="aspect-video [&>div]:size-full"><Poster app={app}/></div>
              <Preparation app={app}/>
            </div>
            {app.id === "app-color-grading" && <Link href="/color-grade" className="text-sm underline">Adjust colours by hand</Link>}
          </section>
        ) : <IntroCard app={app}/>}
        <div className="mx-auto mt-12 max-w-[1280px]">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl sm:text-3xl">Inside the editor</h2>
            <p className="mt-4 leading-7 text-muted-foreground">{app.detail} Check the model and settings before you run.</p>
          </div>
          <section className="mt-14">
            <h2 className="mb-4 text-2xl">More apps</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {others.slice(0, 4).map((item) => <Link key={item.id} href={"/apps/" + item.slug} className="group">
                <div className="mb-3 aspect-video overflow-hidden rounded-xl"><AppArt item={item}/></div>
                <span className="text-sm font-medium group-hover:underline">{item.title}</span>
              </Link>)}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
