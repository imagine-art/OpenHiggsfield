import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { MoodboardIntro } from "@/components/moodboards/board-brand";

export const metadata = { title: "Make a moodboard" };

export default function Page() {
  return <div className={css.page}><LaunchHeader /><MoodboardIntro /></div>;
}
