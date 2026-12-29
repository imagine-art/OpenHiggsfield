import type { Metadata } from "next";
import { IntentLink } from "@/components/intent-link";
import { AreaBackLink } from "@/components/areas/area-page";
import { PageHeader, PageShell } from "@/components/page-shell";
import { PresetGallery } from "@/components/preset-gallery";
import { MOTIONS } from "@/lib/catalog";
import { toPresetCard } from "@/lib/preset-card-data";
import { featuredGallery } from "@/lib/preset-featured";

export const metadata: Metadata = {
  title: "Camera motions",
  description: "Director-grade camera moves for any image: crash zooms, orbits, bullet time and more, filmed by DoP.",
};

export default function Page() {
  return (
    <PageShell>
      <AreaBackLink id="motions" />
      <PageHeader
        title="Camera motions"
        description="Choose a camera move, then add a start frame in the video editor."
      >
        <IntentLink href="/motions-and-effects#mix" className="inline-flex h-11 items-center rounded-full border px-4 text-sm font-medium hover:bg-muted">
          Mix with an effect
        </IntentLink>
      </PageHeader>
      <PresetGallery {...featuredGallery(MOTIONS.map(toPresetCard))} href="/video?preset={id}" noun="moves" />
    </PageShell>
  );
}
