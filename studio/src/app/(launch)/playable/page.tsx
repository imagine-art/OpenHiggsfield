import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { PlayableStudio } from "@/components/playable/editor";

export const metadata = { title: "Game editor" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader />
    <PlayableStudio />
  </div>;
}
