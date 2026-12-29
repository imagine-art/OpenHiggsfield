import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { SeriesLibrary } from "@/components/series-guide/library";

export const metadata = { title: "Studio stories" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader/>
    <main><SeriesLibrary view="original"/></main>
  </div>;
}
