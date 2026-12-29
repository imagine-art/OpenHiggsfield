"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useIsOwner, useHydrated, useStatus } from "@/lib/api";
import { FirstModel } from "@/components/gpu/first-model";
import { canChooseLocalModel } from "@/components/gpu/first-model-choice";
import { usePagePlace } from "@/components/gpu/use-page-place";
import css from "./source.module.css";

const sources = [
  ["local", "My computer"],
  ["colab", "Google Colab"],
  ["cloud", "My API key"],
];

export function SourcePicker() {
  const params = useSearchParams();
  const selected = sources.find(([id]) => id === params.get("source"))?.[0] || "local";
  const place = usePagePlace();
  const owner = useIsOwner();
  const hydrated = useHydrated();
  const connection = useStatus();
  const status = hydrated ? connection.data : undefined;
  const canConfigure = owner && place === "here";
  const cloudOnly = status?.engineMode === "cloud";
  const openOnly = status?.engineMode === "open";
  const control = selected === "cloud" ? "API connections" : "Google Colab setup";
  const needsChange = selected === "cloud" ? openOnly : cloudOnly;
  return <>
    <div className={css.choices} role="group" aria-label="Choose a source">
      {sources.map(([id, label]) => <button key={id} disabled={!hydrated} aria-pressed={id === selected} onClick={() => {
        const url = new URL(location.href);
        url.searchParams.set("source", id);
        url.hash = "setup";
        window.history.replaceState(null, "", url);
      }}>{label}</button>)}
    </div>
    <div className={css.result}>
      {!status ? hydrated && connection.isError ? <p role="alert">Could not check this studio. <button onClick={() => void connection.refetch()}>Try again</button></p> : <p role="status">Checking this studio…</p> :
        selected === "local" ? <>
          <p>Run open models on hardware you control. The studio checks your connection and installed models before you choose what to run.</p>
          {canChooseLocalModel(status, place, owner) ? <FirstModel status={status}/> :
            cloudOnly && canConfigure ? <Link className={css.action} href="/settings#engine">Enable open models</Link> :
            <Link className={css.action} href="/connect">Check your connection</Link>}
        </> : <>
          {selected === "colab" ?
            <p>Take a task to a notebook and bring the output back to your project. Files you transfer go to Google. Sign in there and check GPU availability and usage limits before running.</p> :
            <p>Use a provider you choose. It receives the prompt and reference files for each request you approve. Check costs and provider terms first.</p>}
          {!canConfigure ? <p>Open this page on the computer running the studio as its owner to configure this source.</p> :
            needsChange ? <>
              <p>{openOnly ? "This studio currently uses open models only." : "Google Colab needs open models enabled."}</p>
              <Link className={css.action} href="/settings#engine">Review engine options</Link>
            </> : <Link className={css.action} href={selected === "cloud" ? "/settings#cloud" : "/settings#colab"}>{control}</Link>}
        </>}
    </div>
  </>;
}
