import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { StudioApi } from "@/components/studio-api/studio-api";

export const metadata = { title: "Studio API" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><StudioApi /></main>
    </div>
  );
}
