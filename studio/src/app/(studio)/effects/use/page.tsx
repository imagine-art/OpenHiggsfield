import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EFFECTS } from "@/lib/catalog";
import Effects from "../page";

export const metadata: Metadata = { title: "Use an effect" };

type Request = { searchParams: Promise<{ preset?: string | string[] }> };

async function ChooseEffect({ searchParams }: Request) {
  const { preset } = await searchParams;
  const selected = EFFECTS.find((effect) => effect.id === preset);
  // One editor for the selected effect, its strength, a second effect and the saved draft.
  if (selected) redirect(`/video?preset=${encodeURIComponent(selected.id)}`);
  return (
    <>
      {preset !== undefined && (
        <p role="status" className="bg-muted px-4 py-3 text-center text-sm">
          That effect is unavailable. Choose another from the library.
        </p>
      )}
      <Effects />
    </>
  );
}

export default function Page(props: Request) {
  return (
    <Suspense fallback={<p role="status" className="p-6 text-center">Opening effects…</p>}>
      <ChooseEffect {...props} />
    </Suspense>
  );
}
