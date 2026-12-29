"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { engineForNextPage, useHydrated, useStatus } from "@/lib/api";
import { localChoice, modelPath, type ModelEntry } from "./model-pages";
import css from "./model.module.css";

export function ShotIdeas({sample}:{sample:string}) {
  const ideas=[sample, "A slow crane rises over a yellow tent at sunrise.", "A locked camera watches a sail fill in soft light."];
  const [frame,show]=useState(0);
  return <div className={css.ideas}>
    <button type="button" aria-label="Previous shot" onClick={()=>show((frame+ideas.length-1)%ideas.length)}><ChevronLeft/></button>
    <a href="#start" aria-live="polite" onClick={()=>document.dispatchEvent(new CustomEvent("shot-idea",{detail:ideas[frame]}))}>{ideas[frame]}</a>
    <button type="button" aria-label="Next shot" onClick={()=>show((frame+1)%ideas.length)}><ChevronRight/></button>
  </div>;
}

export function ModelStart({ page, direct }: { page: ModelEntry; direct: boolean }) {
  const router = useRouter();
  const [text,setText] = useState("");
  const [cloud,setCloud] = useState(false);
  useEffect(()=>{
    if (direct || page.slug!=="seedance/2-5") return;
    const fill=(e:Event)=>{
      if (e instanceof CustomEvent && typeof e.detail==="string") setText(e.detail.slice(0,1500));
    };
    document.addEventListener("shot-idea",fill);
    return ()=>document.removeEventListener("shot-idea",fill);
  },[page.slug,direct]);
  const local = localChoice(page.mode);
  const hydrated = useHydrated();
  const query = useStatus();
  const status = hydrated ? query.data : undefined;
  const available = !!page.model && !!status && status.engineMode !== "open";
  const hosted = available && (cloud || status.engineMode === "cloud");
  const offlineOnly = !available && status?.engineMode === "cloud";
  if (direct) {
    return <a href="#start" className={css.primary}>Try it <ArrowUpRight size={16} /></a>;
  }
  return <form id="start" className={css.form} aria-label="Model and idea" onSubmit={event=>{
    event.preventDefault();
    if (!status || offlineOnly) return;
    engineForNextPage(hosted ? "cloud" : "open");
    router.push(modelPath(page,text,hosted));
  }}>
    <textarea value={text} aria-label="Prompt" onChange={event=>setText(event.target.value)} placeholder={page.sample}
      rows={2} maxLength={1500} />
    <div className={css.row}>
      <select aria-label="Model" value={hosted ? page.model : local.id} disabled={offlineOnly} onChange={e=>setCloud(e.target.value===page.model)}>
        <option value={local.id} disabled={status?.engineMode==="cloud"}>{local.name} · Local</option>
        {page.model && <option value={page.model} disabled={!available}>{page.cloudName} · Provider</option>}
      </select>
      <button type="button" onClick={()=>setText(page.sample)}>Sample</button>
      {offlineOnly ? <Link href="/settings#models">Setup</Link> :
        <button type="submit" disabled={!status}>Review <ArrowUpRight size={16}/></button>}
    </div>
    {!status && <p role="status" className="sr-only">Checking available models…</p>}
    {offlineOnly && <p role="status">Enable local models in Settings to use {local.name}.</p>}
  </form>;
}
