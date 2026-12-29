"use client";

import { ArrowRight, Clapperboard, Files, Network, PencilLine, Plus, Settings2, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader, PageShell } from "@/components/page-shell";
import { useStorageClaimed } from "@/components/storage-claim";
import { useDeletingIds } from "@/components/studio/delete-for-good";
import { MediaThumb } from "@/components/studio/result-media";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { signInHref, useGenerations, useViewer } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { HOME_DRAFT, parseHomeDraft } from "@/lib/home-draft";
import { readKept } from "@/lib/kept-draft";
import { userTitle } from "@/lib/library";
import { NEW_CREATION_HREF } from "@/lib/nav";
import { useProjects } from "./use-projects";

const tile = "flex min-w-0 items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";

function Retry({ name, retry }: { name: string; retry: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
      Couldn’t load {name}.
      <Button type="button" variant="outline" className="min-h-11" onClick={retry}>Reload {name}</Button>
    </div>
  );
}

function Projects({ owner }: { owner: boolean }) {
  const { items, boards, films, loading } = useProjects();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = items.filter(p => (p.room + " " + p.title).toLowerCase().includes(needle));
  return (
    <section className="space-y-4" aria-labelledby="profile-projects">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="profile-projects" className="font-heading text-2xl">Projects</h2>
        {items.length > 0 && <input type="search" aria-label="Search projects" placeholder="Search projects" value={query} onChange={e => setQuery(e.target.value)}
          className="min-h-11 w-full rounded-xl border bg-card px-3 text-base sm:w-64" />}
      </div>
      {boards.isError && <Retry name="Canvas boards" retry={() => void boards.refetch()} />}
      {films.isError && <Retry name="Cinema projects" retry={() => void films.refetch()} />}
      {loading && <Skeleton className="h-20 rounded-xl" />}
      {visible.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(p => {
            const Icon = p.room === "cinema" ? Clapperboard : Network;
            return (
              <li key={p.href} className="min-w-0">
                <Link href={p.href} prefetch={false} className={tile}>
                  <Icon aria-hidden className="size-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.title}</p>
                    <p className="text-sm text-muted-foreground">{p.room === "cinema" ? "Cinema" : "Canvas"} · {timeAgo(p.updatedAt)}</p>
                  </div>
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : !loading && !boards.isError && !films.isError && (
        <p role="status" className="text-sm text-muted-foreground">{needle ? "No projects match this search." : "Saved projects will appear here. Start a project to return to it later."}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" className="min-h-11"><Link href="/cinema"><Clapperboard />Open Cinema</Link></Button>
        {owner && <Button asChild variant="outline" className="min-h-11"><Link href="/canvas"><Network />Open Canvas</Link></Button>}
      </div>
    </section>
  );
}

function Creations() {
  const recent = useGenerations({ limit: 6 });
  const deleting = useDeletingIds();
  const items = recent.data?.filter(item => !deleting.has(item.id)) ?? [];
  return (
    <section className="space-y-4" aria-labelledby="profile-recent">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="profile-recent" className="font-heading text-2xl">Recent creations</h2>
        <Button asChild variant="outline" className="min-h-11"><Link href="/library">Library<ArrowRight /></Link></Button>
      </div>
      {recent.isError && <Retry name="creations" retry={() => void recent.refetch()} />}
      {recent.isLoading && <Skeleton className="h-32 rounded-xl" />}
      {items.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {items.map(g => {
            const viewable = g.status === "succeeded" && !!g.outputs[0];
            return (
              <li key={g.id} className="min-w-0">
                <Link prefetch={false} href={viewable ? "/library?open=" + encodeURIComponent(g.id) : "/library"} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                  <div className="relative grid aspect-square place-items-center overflow-hidden rounded-xl border bg-card">
                    {viewable ? <MediaThumb g={g} output={g.outputs[0]} /> : <span className="text-sm capitalize">{g.status}</span>}
                  </div>
                  <p className="mt-2 truncate text-sm group-hover:underline">{userTitle(g)}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : recent.isSuccess && <p className="text-sm text-muted-foreground">Your next creation will appear here.</p>}
    </section>
  );
}

export function Profile() {
  const viewer = useViewer();
  const privateView = viewer.data?.owner || !!viewer.data?.account;
  const claimed = useStorageClaimed();
  const draft = claimed && privateView && readKept(HOME_DRAFT, parseHomeDraft);
  return (
    <PageShell>
      <PageHeader title="Profile" description="Return to your work and manage this workspace." />
      {viewer.isLoading && <Skeleton className="h-44 rounded-2xl" />}
      {viewer.isError && <Retry name="profile" retry={() => void viewer.refetch()} />}
      {viewer.isSuccess && (privateView ? (
        <div className="space-y-10">
          <section className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-5 sm:p-6" aria-label="Workspace">
            <UserRound aria-hidden className="size-12 shrink-0 rounded-full bg-muted p-3" />
            <div className="min-w-0 flex-1 basis-44">
              <h2 className="truncate font-heading text-xl">{viewer.data.account?.email ?? "Studio owner"}</h2>
              <p className="text-sm text-muted-foreground">{viewer.data.owner ? "This installation" : "Private account"}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="min-h-11"><Link href={viewer.data.account ? "/settings#account" : "/settings"}><Settings2 />Settings</Link></Button>
              <Button asChild className="min-h-11"><Link href={NEW_CREATION_HREF}><Plus />New creation</Link></Button>
            </div>
          </section>
          {draft && (
            <Link href="/#start-creating" className={tile}>
              <PencilLine aria-hidden className="size-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <h2 className="font-medium">Resume {draft.mode} draft</h2>
                <p className="truncate text-sm text-muted-foreground">{draft.prompt || "Continue in this tab"}</p>
              </div>
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          )}
          <Projects owner={viewer.data.owner} />
          <Creations />
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border bg-card p-6">
          <Files aria-hidden />
          <p>Sign in to view your private projects and creations.</p>
          <Button asChild className="min-h-11"><Link href={signInHref("login", "/profile")}>Sign in</Link></Button>
        </div>
      ))}
    </PageShell>
  );
}
