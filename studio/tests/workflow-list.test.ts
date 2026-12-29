import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { emptyInventory } from "@/lib/gpu/gather";
import { filterChecks, workflowChecks } from "@/lib/gpu/workflow-list";
import { parseIndex } from "@/lib/gpu/requirements";
const index=parseIndex(JSON.parse(readFileSync("workflows/comfyui/requirements.json","utf8")));

describe("Workflow setup inventory",()=>{
  it("covers the whole installed catalog without promising unreachable devices are ready",()=>{
    const inv=emptyInventory("server",1);
    const all=workflowChecks(inv,index,{account:false});
    expect(all.length).toBeGreaterThanOrEqual(286);
    expect(all.map(i=>i.id)).toEqual(Object.keys(index.workflows).sort());
    expect(filterChecks(all,"","gaps")).toEqual(all);
    expect(filterChecks(all,"","clear")).toEqual([]);
    expect(filterChecks(all," z image turbo ","all").length).toBeGreaterThan(0);
    expect(filterChecks(all,"","unchecked").length).toEqual(Object.values(index.workflows).filter(w=>!w.validated).length);
    expect(workflowChecks(inv,index,{account:true})).toEqual([]);
  });
  it("marks an incomplete probe for a manual check and keeps failures private",()=>{
    const inv=emptyInventory("server",1);
    inv.reachable=true;
    inv.errors.push({step:"read",message:"private diagnostic"});
    const rows=workflowChecks(inv,index,{account:false});
    expect(rows.some(r=>r.state==="ready")).toBe(false);
    expect(rows.some(r=>r.hidden>0)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain("private diagnostic");
    expect(filterChecks(rows,"NO_MATCH","all")).toEqual([]);
  });
});
