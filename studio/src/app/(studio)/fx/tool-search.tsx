"use client";

import { ArrowRight, Bookmark, Search, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { IntentLink } from "@/components/intent-link";
import { useViewerKind } from "@/components/nav/nav-ui";
import { useStoredList } from "@/components/studio/stored-list";
import { useHydrated } from "@/lib/api";
import { fxMatches, type FxChoice } from "@/lib/fx-picker";

export function ToolSearch({ choices }: { choices: FxChoice[] }) {
  const [query, setQuery] = useState("");
  const hydrated = useHydrated();
  const [pins, setPins] = useStoredList("fuobe.fxPins");
  const owner = useViewerKind() === "owner";
  const results = fxMatches(choices, query, pins, owner);
  const searching = !!query.trim();
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- retain a filtered search through browser history
    setQuery(new URLSearchParams(location.search).get("q") ?? "");
  }, []);
  const change = (value: string) => {
    setQuery(value);
    const url = new URL(location.href);
    if (value.trim()) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  };
  const clear = () => {
    change("");
    field.current?.focus();
  };
  return (
    <section aria-label="Find a tool" className="mt-3 min-w-0">
      <div className="relative max-w-xl">
        <Search aria-hidden className="pointer-events-none absolute top-3.5 left-4 size-4 text-muted-foreground" />
        <input ref={field} type="search" disabled={!hydrated} aria-label="Search FX tools" placeholder="Search tools, effects and apps" value={query}
          onChange={event => change(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") { event.preventDefault(); clear(); }
            if (event.key === "ArrowDown" || event.key === "Enter") {
              event.preventDefault();
              list.current?.querySelector("a")?.focus();
            }
          }}
          className="h-11 w-full scroll-mt-20 rounded-full border bg-muted/40 px-11 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-[15px] [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" onClick={clear} aria-label="Clear FX search" className="absolute top-0 right-0 grid size-11 place-items-center rounded-full hover:bg-muted">
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      {(searching || results.length > 0) && (
        <div className="mt-4 space-y-2">
          <p role="status" className="text-sm text-muted-foreground">
            {searching ? results.length ? `${results.length} matching ${results.length === 1 ? "tool" : "tools"}` : "No matching tools. Try a shorter search or clear it." : "Saved on this device"}
          </p>
          <ul ref={list} aria-label={searching ? "Matching tools" : "Saved tools"} className="grid max-h-[50dvh] gap-2 overflow-auto p-1 sm:grid-cols-2 xl:grid-cols-3">
            {results.map(item => {
              const pinned = pins.includes(item.id);
              return (
                <li key={item.href} className="flex min-w-0 items-center gap-1 rounded-xl border bg-card pr-1">
                  <IntentLink href={item.href} className="group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-3 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium wrap-anywhere">{item.label}</span>
                      <span className="block text-xs text-muted-foreground">{item.group}</span>
                    </span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </IntentLink>
                  <button type="button" aria-pressed={pinned} aria-label={`${pinned ? "Unsave" : "Save"} ${item.label}`}
                    onClick={() => {
                      if (!searching && pinned) field.current?.focus();
                      setPins(previous => pinned ? previous.filter(id => id !== item.id) : [item.id, ...previous]);
                    }}
                    className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Bookmark aria-hidden className={pinned ? "size-4 fill-primary text-primary" : "size-4"} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
