import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { CelVideo } from "@/components/cel-video/cel-video";

export const metadata = { title: "Cel video" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><CelVideo /></main>
    </div>
  );
}
