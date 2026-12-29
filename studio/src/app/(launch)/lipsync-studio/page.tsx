import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { VideoEntry } from "@/components/video-entry/video-entry";

export const metadata = { title: "Lip sync and avatars" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><VideoEntry page="lipsync-studio" /></main>
    </div>
  );
}
