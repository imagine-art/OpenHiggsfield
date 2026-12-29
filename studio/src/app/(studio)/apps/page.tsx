import { ILLUSTRATED } from "@/lib/illustrated";
import type { Metadata } from "next";
import { LayoutGrid } from "lucide-react";
import { MoreInFuobe } from "@/components/areas/area-page";
import { AppsSection, HomeFooter } from "@/components/home/home-sections";
import { PhoneBar } from "@/components/phone-bar";
import { AppShelf } from "@/components/apps/app-shelf";
import { LiveDemo } from "@/components/live/live-demo";
import { PresetGallery, type LinkCard } from "@/components/preset-gallery";
import { appsAreaShowcase } from "@/lib/area-showcase";
import { APPS } from "@/lib/catalog";
import { toPresetCard } from "@/lib/preset-card-data";
import { featuredGallery } from "@/lib/preset-featured";

export const metadata: Metadata = {
  title: "Apps",
  description: "One-click AI apps for faces, products, styles and fun.",
  alternates: { canonical: "/apps" },
};

/** Tools of their own, first in the gallery. */
const LEADING: LinkCard[] = [
  {
    href: "/live-edit?from=apps",
    title: "Live edit",
    line: "Type a change and watch it happen",
    words: "realtime live as you type instant change edit",
    badge: "New",
    cover: <LiveDemo compact className="absolute inset-0 rounded-none" />,
  },
];

/** Full catalog in every edition. Keep the original interactive comparisons only when licensed media is installed. */
export default async function Page() {
  const start = ILLUSTRATED ? null : await appsAreaShowcase();
  return (
    <div className="flex min-h-content min-w-0 flex-col">
      <PhoneBar/>
      <div className="mx-auto w-full min-w-0 max-w-[1296px] flex-1 px-4 pt-5 pb-16 sm:px-6 md:pt-[7px]">
        <header className="mb-8">
          <LayoutGrid aria-hidden className="mb-7 hidden size-6 md:block"/>
          <h1 className="text-[clamp(32px,10.25vw,40px)]/10 font-bold tracking-tight uppercase sm:text-[48px]/12">
            Explore <span className="block text-brand-text sm:inline">studio apps</span>
          </h1>
          <p className="mt-3 text-sm/5 text-muted-foreground sm:mt-4">
            {ILLUSTRATED ? "Browse illustrated tools for photos, clips and design. Open an app to work with your own files." :
              "Choose a tool for a portrait, a product shot or a video and bring your own files."}
          </p>
        </header>
        <section aria-label="App library" id="every-app">
          <PresetGallery
            {...featuredGallery(APPS.map(toPresetCard))}
            href="/apps/{id}" noun="apps" leading={LEADING}
            appHighlights={<>
              <AppShelf/>
              {start && <AppsSection facts={start.facts} beforeAfter={start.beforeAfter} reveals={start.reveals}
                start={{ title: "Before and after", line: "Slide across an image to compare the two versions." }}/>}
            </>}
          />
        </section>
        <MoreInFuobe current="apps"/>
        <HomeFooter/>
      </div>
    </div>
  );
}
