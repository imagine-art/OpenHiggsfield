import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { creatorPage } from "@/components/creator-profiles/catalog";
import { CreatorScreen } from "@/components/creator-profiles/screen";

type Props = { params: Promise<{ path?: string[] }> };

export async function generateMetadata({ params }: Props) {
  const page = creatorPage((await params).path);
  return { title: page?.title ?? "Studio collections" };
}

async function Content({ params }: Props) {
  const page = creatorPage((await params).path);
  if (!page) notFound();
  return <div className={base.page}>
    {page.type !== "guide" && <LaunchHeader />}
    <main><CreatorScreen key={page.type + page.title} page={page} /></main>
  </div>;
}

export default function Page(props: Props) {
  return <Suspense fallback={<p role="status" className="p-6">Opening collection…</p>}><Content {...props} /></Suspense>;
}
