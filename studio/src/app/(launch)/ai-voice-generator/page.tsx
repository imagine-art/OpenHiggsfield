import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { AudioEntry } from "@/components/audio-entry/audio-entry";

export const metadata = { title: "Voice generator" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><AudioEntry page="ai-voice-generator" /></main>
    </div>
  );
}
