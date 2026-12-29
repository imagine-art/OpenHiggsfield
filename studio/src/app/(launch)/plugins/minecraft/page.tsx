import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { PluginEntry } from "@/components/plugin-entry/plugin-entry";

export const metadata = { title: "Minecraft texture pack" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><PluginEntry page="plugins/minecraft" /></main>
    </div>
  );
}
