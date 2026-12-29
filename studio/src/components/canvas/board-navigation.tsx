"use client";

import { Panel, useReactFlow, useViewport } from "@xyflow/react";
import { Map, Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Command, CommandDialog, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { findOnCanvas, type CanvasMatch } from "@/lib/canvas-find";
import type { CanvasPage } from "@/lib/catalog/canvas-board";

const zooms = [25, 50, 75, 100, 125, 150, 200];
function ZoomChoice() {
  const rf = useReactFlow();
  const zoom = Math.round(useViewport().zoom * 100);
  return (
    <select
      aria-label="Board zoom"
      className="h-[30px] cursor-pointer rounded-lg bg-popover px-1 text-xs tabular-nums hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring max-md:h-11"
      value={zoom}
      onChange={e => void rf.zoomTo(Number(e.target.value) / 100)}
    >
      {!zooms.includes(zoom) && <option value={zoom}>{zoom}%</option>}
      {zooms.map(z => <option key={z} value={z}>{z}%</option>)}
    </select>
  );
}

const control = "grid h-[30px] min-w-[30px] place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:size-11";

export function BoardNavigation({ page, pages, jump, showMap, toggleMap }: {
  page: string;
  pages: () => CanvasPage[];
  jump: (match: CanvasMatch) => void;
  showMap: boolean;
  toggleMap?: () => void;
}) {
  const [search, setSearch] = useState<CanvasPage[] | null>(null);
  const [query, setQuery] = useState("");
  const { results, count } = useMemo(() => findOnCanvas(search ?? [], page, query), [search, page, query]);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Panel position="bottom-left" className="ml-14! flex items-stretch rounded-xl border bg-popover shadow-normal md:max-lg:flex-col" data-board-ui>
      <ZoomChoice />
      <button ref={trigger} aria-label="Find on canvas" title="Find on canvas" className={control} onClick={() => { setQuery(""); setSearch(pages()); }}>
        <Search className="size-4" />
      </button>
      {toggleMap && (
        <button aria-label="Mini map" title={showMap ? "Hide mini map" : "Show mini map"} aria-pressed={showMap} className={control + " aria-pressed:bg-brand-faint aria-pressed:text-brand-text"} onClick={toggleMap}>
          <Map className="size-4" />
        </button>
      )}
      <CommandDialog
        open={!!search}
        onOpenChange={v => { if (!v) setSearch(null); }}
        title="Find on canvas"
        description="Search all pages for steps, prompts, notes, tables and comments."
        className="top-[15dvh]! translate-y-0!"
        onCloseAutoFocus={e => { e.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}
      >
        <Command shouldFilter={false} label="Find on canvas">
          <CommandInput placeholder="Find a step, prompt or comment" value={query} onValueChange={setQuery} />
          <CommandList className="max-h-[min(48dvh,360px)]">
            <CommandEmpty>{query ? "No matches. Try another word." : "Add a step to start searching."}</CommandEmpty>
            {results.map(result => (
              <CommandItem
                key={JSON.stringify([result.pageId, result.id])}
                value={JSON.stringify([result.pageId, result.id])}
                className="min-h-11"
                onSelect={() => { setSearch(null); jump(result); }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{result.title}</span>
                  {result.detail && <span className="block truncate text-xs text-muted-foreground">{result.detail}</span>}
                </span>
                <span className="max-w-[28%] truncate text-xs text-muted-foreground">{result.pageName}</span>
              </CommandItem>
            ))}
          </CommandList>
          {count > results.length && <p role="status" className="px-2 py-1 text-xs text-muted-foreground">Showing {results.length} of {count}. Add a word to narrow the list.</p>}
        </Command>
      </CommandDialog>
    </Panel>
  );
}
