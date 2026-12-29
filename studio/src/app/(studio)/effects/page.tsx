import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { PhoneBar } from "@/components/phone-bar";
import { PresetGallery } from "@/components/preset-gallery";
import { EFFECTS } from "@/lib/catalog";
import { toPresetCard } from "@/lib/preset-card-data";
import { featuredGallery } from "@/lib/preset-featured";

export const metadata: Metadata = {
  title: "Effects",
  description: "Find a visual effect, choose a starting frame and adjust the strength in your video.",
};

export default function Page() {
  return (
    <div className="flex min-h-content min-w-0 flex-col">
      <PhoneBar />
      <div className="mx-auto w-full min-w-0 px-3 pt-3 pb-16 sm:px-[19px]">
        <PresetGallery
          {...featuredGallery(EFFECTS.map(toPresetCard))}
          href="/effects/use?preset={id}"
          noun="effects"
          effectIntro={
            <header className="flex flex-col items-center gap-4 text-center sm:pb-4">
              <IntentLink
                href="/motions-and-effects"
                className="inline-flex h-[38px] items-center justify-center gap-1 rounded-full border px-4 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronLeft className="size-4" /> Motions &amp; effects
              </IntentLink>
              <h1 className="font-heading text-[clamp(40px,9vw,96px)] leading-[1.04] tracking-tight">Effects library</h1>
            </header>
          }
        />
      </div>
    </div>
  );
}
