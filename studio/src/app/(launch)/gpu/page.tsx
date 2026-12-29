import { Suspense } from "react";
import Link from "next/link";
import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { SourcePicker } from "./source-picker";
import css from "./source.module.css";

export const metadata = { title: "Choose a GPU" };

function Processor() {
  return <svg className={css.art} aria-hidden viewBox="0 0 640 392">
    <defs>
      <linearGradient id="plate" x1="0%" x2="100%" y1="50%" y2="65%">
        <stop stopColor="#387364"/><stop offset=".52" stopColor="#87ffd2"/><stop offset="1" stopColor="#365296"/>
      </linearGradient>
      <linearGradient id="lid" x1="0%" x2="100%" y1="0%" y2="80%">
        <stop stopColor="#a1ffdd"/><stop offset=".62" stopColor="#4d8fa6"/><stop offset="1" stopColor="#273451"/>
      </linearGradient>
    </defs>
    {Array.from({ length: 19 }, (_, i) => <path key={i} fill="none" opacity={0.9 - i * 0.033}
      d={`M0 ${104 + i * 13} L168 ${186 + i * 5} L320 ${108 + i * 9} L494 ${198 + i * 5} L640 ${124 + i * 13}`} stroke="url(#plate)"/>)}
    {Array.from({ length: 7 }, (_, i) => <g key={i} transform={`translate(0,${i === 6 ? -32 : 62 - i*12})`}>
      <path d="M136 177 L320 83 L504 177 V186 L320 281 L136 186Z" fill="#152431" stroke="url(#plate)"/>
      <path d="M136 177 L320 83 L504 177 L320 272Z" fill={i === 6 ? "url(#lid)" : "#253441"} stroke="url(#plate)"/>
    </g>)}
    <g transform="translate(320 147) matrix(.87 .45 -.87 .45 0 0)">
      <rect x="-82" y="-82" width="164" height="164" rx="16" fill="#10202b" stroke="#abd5cd" strokeWidth="3"/>
      {Array.from({ length: 5 }, (_, i) => <rect key={i} x={-58+i*23} y="-39" width="15" height={28+i*12} rx="5" fill="url(#plate)" />)}
    </g>
  </svg>;
}

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader/>
    <main className={css.main}>
      <section className={css.hero}>
        <Processor/>
        <h1>Make images and video <span>on the GPU you choose</span></h1>
        <a href="#setup">Compare options ↓</a>
      </section>
      <section id="setup" aria-labelledby="sources" className={css.setup}>
        <h2 id="sources">Choose where your project runs and who processes your files.</h2>
        <Suspense fallback={<p role="status">Checking this studio…</p>}><SourcePicker/></Suspense>
      </section>
      <section className={css.follow}>
        <h2>Ready to create?</h2>
        <Link href="/image">Make a still</Link>
        <Link href="/video">Create a clip</Link>
        <Link href="/canvas">Build a workflow</Link>
      </section>
    </main>
  </div>;
}
