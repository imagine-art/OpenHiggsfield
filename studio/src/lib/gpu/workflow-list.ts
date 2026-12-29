import { workflowReadiness, type ReadinessContext } from "./readiness";
import type { GpuInventory, RequirementIndex, WorkflowCheck } from "./types";

export function workflowChecks(inv: GpuInventory, index: RequirementIndex, context: ReadinessContext): WorkflowCheck[] {
  if (context.account) return [];
  const unseen = new Set<string>();
  const known = new Set([...inv.nodes.have, ...inv.nodes.missing]);
  const partial = inv.errors.length>0;
  return Object.keys(index.workflows).sort().map(id=>{
    const requirements=index.workflows[id];
    const check=workflowReadiness(id,inv,index,context);
    unseen.clear();
    for(const name of [...requirements.core,...Object.values(requirements.packs).flat()]) {
      if(!known.has(name)) unseen.add(name);
    }
    const hidden=unseen.size + check.unobservable.length;
    const uncertain=check.state==="ready" && (hidden>0 || partial);
    return {
      id, state:uncertain?"unknown":check.state, accepted:requirements.validated===true,
      needs:check.needs.length, hidden, firstRun:check.firstRun.length>0,
      issue:check.reason || check.needs[0]?.label || (uncertain?"Some requirements could not be checked.":undefined)
    };
  });
}

export function filterChecks(items:WorkflowCheck[],query:string,filter:string) {
  const tokens=query.trim().toLowerCase().split(/[\s-]+/);
  return items.filter(item=>{
    if(filter==="unchecked" && item.accepted) return false;
    if(filter==="gaps" && item.state==="ready") return false;
    if(filter==="clear" && item.state!=="ready") return false;
    const words=(item.id+" "+(item.issue||"")).toLowerCase();
    return tokens.every(token=>words.includes(token));
  });
}
