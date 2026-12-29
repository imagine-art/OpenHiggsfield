import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { AudioEntry } from "@/components/audio-entry/audio-entry";

export const metadata = { title: "Text to speech" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><AudioEntry page="text-to-speech" /></main>
    </div>
  );
}
