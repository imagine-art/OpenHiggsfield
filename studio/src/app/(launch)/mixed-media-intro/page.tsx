import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { VideoEntry } from "@/components/video-entry/video-entry";

export const metadata = { title: "Mixed-media animation" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><VideoEntry page="mixed-media-intro" /></main>
    </div>
  );
}
