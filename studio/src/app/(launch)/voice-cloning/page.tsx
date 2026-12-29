import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { AudioEntry } from "@/components/audio-entry/audio-entry";

export const metadata = { title: "Voice cloning" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><AudioEntry page="voice-cloning" /></main>
    </div>
  );
}
