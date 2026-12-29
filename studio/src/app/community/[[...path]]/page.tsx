import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Community } from "@/components/community/community";
import { communityRoute } from "@/lib/community-guide";

export const metadata: Metadata = { title: "Community", robots: { index: false, follow: false } };
type Params = { params: Promise<{ path?: string[] }> };

async function Screen({ params }: Params) {
  const route = communityRoute((await params).path);
  if (!route) notFound();
  return <Community key={route.section + route.id} {...route} />;
}

export default function Page({ params }: Params) {
  return <Suspense fallback={<div role="status" className="min-h-dvh bg-black p-8 text-white">Opening community…</div>}><Screen params={params} /></Suspense>;
}
