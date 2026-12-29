import Link from "next/link";
import type { Metadata } from "next";
import { Studio } from "@/components/studio/studio";
import { exampleRow } from "@/lib/examples/catalog";
import { localImage } from "@/lib/self-hosted-studios";

export const metadata: Metadata = { title: "Create image" };

export default function Page() {
  return (
    <Studio
      config={localImage}
      examples={exampleRow("studio:image")}
      tabs={
        <div className="flex items-center gap-2 px-4 pb-2 text-xs sm:px-6">
          <Link href="/image/pixel-art" className="rounded-full border px-3 py-2 font-medium hover:bg-accent">Pixel art</Link>
          <span className="text-muted-foreground">Free in your browser</span>
        </div>
      }
    />
  );
}
