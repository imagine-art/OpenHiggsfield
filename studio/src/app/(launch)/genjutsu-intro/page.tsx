import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { SwapEntry } from "@/components/video-entry/swap-entry";
import { genjutsuLive } from "@/server/genjutsu-live";

export const metadata = { title: "Video swap guide" };

export default function Page() {
  return <div className={css.page}>
    <LaunchHeader />
    <main><SwapEntry live={genjutsuLive()} /></main>
  </div>;
}
