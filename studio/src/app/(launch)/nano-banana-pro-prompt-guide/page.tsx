import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { PromptGuide } from "@/components/learning/lessons";

export const metadata = { title: "Build an image prompt" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader />
    <PromptGuide />
  </div>;
}
