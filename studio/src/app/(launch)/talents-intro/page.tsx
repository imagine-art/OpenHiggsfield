import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { Studio } from "@/components/creator-profiles/studio";

export const metadata = { title: "Cast guide" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><Studio page="talents-intro" /></main>
    </div>
  );
}
