import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { PluginEntry } from "@/components/plugin-entry/plugin-entry";

export const metadata = { title: "After Effects import" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><PluginEntry page="plugins/after-effects" /></main>
    </div>
  );
}
