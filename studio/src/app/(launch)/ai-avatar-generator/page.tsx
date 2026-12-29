import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { Studio } from "@/components/creator-profiles/studio";

export const metadata = { title: "Avatar maker" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><Studio page="ai-avatar-generator" /></main>
    </div>
  );
}
