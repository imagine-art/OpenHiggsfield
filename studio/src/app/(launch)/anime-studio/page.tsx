import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { Suspense } from "react";
import { SeriesEditor } from "@/components/series-guide/editor";

export const metadata = { title: "Episode studio" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader/>
    <main><Suspense fallback={<p role="status">Opening the editor…</p>}><SeriesEditor/></Suspense></main>
  </div>;
}
