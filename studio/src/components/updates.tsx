"use client";

import { BRAND } from "@/lib/brand";
import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@/lib/api";

/** About's line: "Fuobe <version>" and the commit, as /api/version says them. */
export function AppVersion() {
  const hydrated = useHydrated();
  const q = useQuery({
    queryKey: ["app-version"],
    queryFn: async () => {
      const res = await fetch("/api/version", { cache: "no-store" });
      if (!res.ok) throw new Error("no answer");
      return (await res.json()) as { version?: string; commit?: string | null };
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
  if (!hydrated || !q.data?.version) return null;
  const commit = q.data.commit?.slice(0, 12);
  return (
    <p className="basis-full text-[13px] text-muted-foreground" data-testid="app-version">
      <span className="font-medium text-foreground">{BRAND.name} {q.data.version}</span>
      {commit && (
        <>
          {" · "}commit <span className="font-mono text-[12px]">{commit}</span>
        </>
      )}
    </p>
  );
}
