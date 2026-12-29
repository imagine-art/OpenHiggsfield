import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { HelpCenter } from "@/components/learning/lessons";

export const metadata = { title: "Studio help" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader />
    <HelpCenter />
  </div>;
}
