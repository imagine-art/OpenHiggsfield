import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { GameInvite } from "@/components/playable/intro";

export const metadata = { title: "Make a game" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader />
    <main><GameInvite /></main>
  </div>;
}
