"use client";

import { useState } from "react";
import { openGpuSetup } from "@/hooks/use-gpu";
import type { Readiness, WorkflowCheck } from "@/lib/gpu/types";
import { filterChecks } from "@/lib/gpu/workflow-list";

const label:Record<Readiness,string> = {
  ready:"Setup checks passed", almost:"One step left", setup:"Needs setup", gpu:"Needs more memory",
  unsupported:"Unavailable on this computer", unknown:"Check incomplete",
};
export function WorkflowList({items}:{items:WorkflowCheck[]}) {
  const [search,setSearch]=useState("");
  const [filter,setFilter]=useState("all");
  const visible=filterChecks(items,search,filter);
  return <details className="rounded-xl border p-3">
    <summary className="cursor-pointer py-2 text-sm font-medium">Advanced · Check all {items.length} workflows</summary>
    <p className="mb-3 text-sm text-muted-foreground">Each row checks the files and tools on the connected computer. Queue acceptance means the graph passed a submission check. Only a completed sample proves the result. Review setup before downloading any files.</p>
    <div className="flex flex-wrap gap-2">
      <input aria-label="Find a workflow" type="search" value={search} onChange={e=>setSearch(e.target.value)}
        className="h-11 min-w-0 flex-1 basis-48 rounded-lg border px-3 text-base" placeholder="Find a workflow"/>
      <select className="h-11 max-w-full rounded-lg border bg-background px-2 text-sm" aria-label="Workflow check" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">All workflows</option>
        <option value="gaps">Needs attention</option>
        <option value="clear">Setup checks passed</option>
        <option value="unchecked">No acceptance record</option>
      </select>
    </div>
    <p className="my-2 text-sm" role="status">{visible.length ? visible.length+" of "+items.length+" workflows" : "No matches. Try another name or filter."}</p>
    <ul className="max-h-96 divide-y overflow-auto overscroll-contain" aria-label="Workflow checks">
      {visible.map(w=><li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
          <h3 className="font-medium">{w.id}</h3>
          <p>{label[w.state]} · {w.accepted?"Queue accepted":"No acceptance record"}</p>
          {w.issue && <p className="text-muted-foreground">{w.issue}{w.needs>1?" and "+(w.needs-1)+" more":""}</p>}
          {w.firstRun && <p>May download files on first use.</p>}
        </div>
        <button type="button" aria-label={"Review setup for "+w.id} className="h-11 rounded-lg border px-3 hover:bg-muted"
          onClick={()=>openGpuSetup({ref:`workflow:${w.id}`,name:w.id})}>Review setup</button>
      </li>)}
    </ul>
  </details>;
}
