"use client";

import { useQuery } from "@tanstack/react-query";
import { FolderOpen, RefreshCw } from "lucide-react";
import type { Asset } from "@/lib/api";
import type { Generation } from "@/lib/catalog/types";

/** Use the viewer-scoped lists, even for direct links. An upload id must not resolve to a generation, or vice versa. */
export async function libraryItem(id: string, uploads: boolean, signal: AbortSignal) {
  const url = uploads
    ? "/api/assets?" + new URLSearchParams({ source: "upload", id, limit: "1" })
    : "/api/generations?" + new URLSearchParams({ q: id, steps: "1", limit: "5" });
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Library unavailable");
  const { items } = await response.json();
  if (!Array.isArray(items)) throw new Error("Incomplete Library response");
  if (uploads) {
    const asset = (items as Asset[]).find((a) => a.id === id && a.source === "upload");
    return asset ? { asset } : null;
  }
  const result = (items as Generation[]).find((g) => g.id === id && g.status === "succeeded" && g.outputs.length > 0);
  return result ? { result } : null;
}

export function useLibraryItem(id: string | null, uploads: boolean, enabled: boolean) {
  return useQuery({
    queryKey: ["library-item", uploads ? "upload" : "generation", id],
    enabled: !!id && enabled,
    queryFn: ({ signal }) => libraryItem(id!, uploads, signal),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function LibraryNotice({ title, retry, back, busy }: {
  title: string; retry?: () => void; back?: () => void; busy?: boolean;
}) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 sm:px-5" data-library-notice>
      <FolderOpen className="size-5 text-muted-foreground" aria-hidden />
      <div className="min-w-48 flex-1">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {retry ? "Check the connection and try again. Your search and view settings are still here." :
            "The item may have moved or been removed. Check your uploads or recent results."}
        </p>
      </div>
      {retry && (
        <button className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={busy} onClick={retry}>
          <RefreshCw className="size-4" aria-hidden/>{busy ? "Retrying" : "Try again"}
        </button>
      )}
      {back && <button className="h-10 shrink-0 rounded-full border px-4 text-sm hover:bg-muted" onClick={back}>Back to Library</button>}
    </div>
  );
}
