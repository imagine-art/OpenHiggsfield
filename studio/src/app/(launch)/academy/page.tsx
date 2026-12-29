import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { Academy } from "@/components/learning/lessons";

export const metadata = { title: "Studio academy" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader />
    <Academy />
  </div>;
}
