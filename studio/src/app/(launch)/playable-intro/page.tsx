import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { GameInvite } from "@/components/playable/intro";

export const metadata = { title: "Interactive previews" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader />
    <main><GameInvite compact /></main>
  </div>;
}
